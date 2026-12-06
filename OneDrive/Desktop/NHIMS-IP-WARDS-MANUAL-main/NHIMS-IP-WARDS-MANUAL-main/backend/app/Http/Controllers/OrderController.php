<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Support\ClinicalTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OrderController
{
    private const TYPES = ['diagnostic', 'drug', 'supply'];

    private const FREQUENCY_OPTIONS = [
        'Once', 'Daily', 'Twice daily', 'Three times daily', 'Four times daily', 'As needed', 'As per instruction',
    ];

    /** Routes a drug order line can name; each drug item suggests its usual one. */
    private const ROUTES = [
        'Oral', 'Sublingual', 'IV', 'IV Infusion', 'IM', 'Subcutaneous', 'Topical', 'Inhalation', 'Rectal',
    ];

    /** Pharmacy order priorities; Routine is the usual choice. */
    private const PRIORITIES = ['Routine', 'Urgent', 'STAT'];

    /** Stores that issue medication and medical supplies to the wards. */
    private const STORES = ['IP Pharmacy', 'Pharmacy Satellite', 'Central Supply'];

    /** Item fields each order type accepts besides catalog_item_id and quantity. */
    private const ITEM_FIELDS = [
        'diagnostic' => [],
        'drug' => [
            'frequency', 'instructions', 'dose', 'intake_quantity', 'start_date', 'days', 'priority', 'store', 'remarks',
            'discharge_medication', 'route',
        ],
        'supply' => ['start_date', 'store'],
    ];

    public function index(Request $request, int $admission): JsonResponse
    {
        $record = Admission::details()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);
        $canOrder = $record->status === Admission::UNDER_CARE;

        return response()->json([
            'admission' => $record->payload(),
            'orders' => $this->orders($admission),
            'catalog' => $canOrder ? $this->catalog() : [],
            'frequency_options' => $canOrder ? self::FREQUENCY_OPTIONS : [],
            'routes' => $canOrder ? self::ROUTES : [],
            'priorities' => $canOrder ? self::PRIORITIES : [],
            'stores' => $canOrder ? self::STORES : [],
            'physicians' => $canOrder ? DB::table('physicians')->orderBy('name')->get(['id', 'name']) : [],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();
        $admissionRecord = Admission::query()->findOrFail($admission);
        $user->authorizeWard($admissionRecord->ward_id);
        $this->ensureUnderCare($admissionRecord);

        $type = $request->input('type');
        $fields = is_string($type) ? (self::ITEM_FIELDS[$type] ?? []) : [];
        $accepts = fn (string $field): bool => in_array($field, $fields, true);
        $itemOnly = fn (string $field): array => [Rule::prohibitedIf(! $accepts($field)), 'nullable'];
        $payload = $request->validate([
            'type' => ['required', Rule::in(self::TYPES)],
            'request_key' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
            'consulting_doctor_id' => ['nullable', 'integer', 'min:1', Rule::exists('physicians', 'id')],
            'remarks' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:50'],
            'items.*' => ['required', 'array:catalog_item_id,quantity,'.implode(',', self::ITEM_FIELDS['drug'])],
            'items.*.catalog_item_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => [Rule::requiredIf(in_array($type, ['drug', 'supply'], true)), 'nullable', 'integer', 'between:1,100000'],
            'items.*.frequency' => [Rule::requiredIf($type === 'drug'), ...$itemOnly('frequency'), 'string', 'max:100'],
            'items.*.instructions' => [...$itemOnly('instructions'), 'string', 'max:500'],
            'items.*.dose' => [...$itemOnly('dose'), 'string', 'max:100'],
            'items.*.intake_quantity' => [...$itemOnly('intake_quantity'), 'numeric', 'decimal:0,2', 'min:0.01', 'max:10000'],
            'items.*.start_date' => [...$itemOnly('start_date'), ClinicalTime::INPUT_RULE],
            'items.*.days' => [...$itemOnly('days'), 'integer', 'between:1,365'],
            'items.*.priority' => [...$itemOnly('priority'), Rule::in(self::PRIORITIES)],
            'items.*.store' => [...$itemOnly('store'), Rule::in(self::STORES)],
            'items.*.remarks' => [...$itemOnly('remarks'), 'string', 'max:500'],
            'items.*.discharge_medication' => [...$itemOnly('discharge_medication'), 'boolean'],
            'items.*.route' => [...$itemOnly('route'), Rule::in(self::ROUTES)],
        ]);
        $items = collect($payload['items'])->map(fn (array $item) => [
            'catalog_item_id' => (int) $item['catalog_item_id'],
            'quantity' => $payload['type'] === 'diagnostic' ? 1 : (int) $item['quantity'],
            'frequency' => $item['frequency'] ?? null,
            'instructions' => $item['instructions'] ?? null,
            'dose' => $item['dose'] ?? null,
            'intake_quantity' => isset($item['intake_quantity']) ? round((float) $item['intake_quantity'], 2) : null,
            'start_at' => isset($item['start_date']) ? ClinicalTime::fromInput($item['start_date']) : null,
            'days' => isset($item['days']) ? (int) $item['days'] : null,
            'priority' => $item['priority'] ?? null,
            'store' => $item['store'] ?? null,
            'remarks' => $item['remarks'] ?? null,
            'discharge_medication' => (bool) ($item['discharge_medication'] ?? false),
            'route' => $item['route'] ?? null,
        ]);
        $order = [
            'consulting_doctor_id' => isset($payload['consulting_doctor_id']) ? (int) $payload['consulting_doctor_id'] : null,
            'remarks' => $payload['remarks'] ?? null,
        ];

        $admittedAt = Carbon::parse($admissionRecord->admitted_at)->startOfMinute();
        foreach ($items as $index => $item) {
            if ($item['start_at']?->lessThan($admittedAt)) {
                throw ValidationException::withMessages([
                    "items.$index.start_date" => 'The start date cannot be earlier than the admission date.',
                ]);
            }
        }

        $fingerprint = hash('sha256', json_encode([
            $payload['type'],
            $items->map(fn (array $item) => ['start_at' => $item['start_at']?->toIso8601String()] + $item)
                ->sortBy('catalog_item_id')->values(),
            $order,
        ], JSON_THROW_ON_ERROR));

        $result = DB::transaction(function () use ($admission, $user, $payload, $items, $order, $fingerprint): array {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard($record->ward_id);
            $this->ensureUnderCare($record);

            $prior = DB::table('orders')->where('admission_id', $admission)
                ->where('request_key', $payload['request_key'])->first(['id', 'request_fingerprint']);
            if ($prior) {
                abort_unless(hash_equals($prior->request_fingerprint, $fingerprint), 409, 'This order request was already used with different items.');

                return ['order' => $this->orders($admission, $prior->id)->first(), 'created' => false];
            }

            $catalog = DB::table('catalog_items')->where('type', $payload['type'])->where('active', true)
                ->whereIn('id', $items->pluck('catalog_item_id'))->get()->keyBy('id');

            foreach ($items as $index => $item) {
                if (! $catalog->has($item['catalog_item_id'])) {
                    throw ValidationException::withMessages([
                        "items.$index.catalog_item_id" => 'Choose an available item for this type of order.',
                    ]);
                }
            }

            $orderId = DB::table('orders')->insertGetId($order + [
                'admission_id' => $record->id,
                'type' => $payload['type'],
                'request_key' => $payload['request_key'],
                'request_fingerprint' => $fingerprint,
                'created_by' => $user->id,
                'created_at' => now(),
            ]);
            DB::table('order_items')->insert($items->map(function (array $item) use ($catalog, $orderId): array {
                $entry = $catalog->get($item['catalog_item_id']);

                return $item + ['order_id' => $orderId, 'name' => $entry->name, 'code' => $entry->code, 'unit' => $entry->unit];
            })->all());

            return ['order' => $this->orders($admission, $orderId)->first(), 'created' => true];
        }, attempts: 3);

        return response()->json(['order' => $result['order']], $result['created'] ? 201 : 200)
            ->header('Cache-Control', 'no-store');
    }

    /**
     * The active catalog. Drug items also carry their stock on hand in each store, for the Trade list.
     */
    private function catalog(): Collection
    {
        // Within a generic, by code: the base item (RX-PARA, the tablet) comes before its variants (RX-PARA-AMP),
        // so the Pharmacy tab's green Add, which takes the generic's first item, adds the base item.
        $items = DB::table('catalog_items')->where('active', true)->orderBy('name')->orderBy('code')->get([
            'id', 'type', 'code', 'name', 'item_name', 'unit', 'department', 'service_center', 'dosage_form', 'strength',
            'default_route',
        ]);
        $stocks = DB::table('catalog_item_stocks')->whereIn('catalog_item_id', $items->where('type', 'drug')->pluck('id'))
            ->whereIn('store', self::STORES)->get(['catalog_item_id', 'store', 'quantity'])->groupBy('catalog_item_id');

        return $items->map(function (object $item) use ($stocks): array {
            $entry = (array) $item;
            if ($item->type === 'drug') {
                // Every store, in the usual order, with 0 where the item has no stock record.
                $byStore = $stocks->get($item->id, collect())->keyBy('store');
                $entry['stocks'] = array_map(fn (string $store): array => [
                    'store' => $store,
                    'quantity' => (float) ($byStore->get($store)?->quantity ?? 0),
                ], self::STORES);
            }

            return $entry;
        });
    }

    private function ensureUnderCare(Admission $admission): void
    {
        abort_if($admission->status === Admission::DISCHARGED, 409, 'This patient has already been discharged.');
        abort_unless($admission->status === Admission::UNDER_CARE, 409, 'Receive this patient before creating an order.');
    }

    private function orders(int $admission, ?int $orderId = null): Collection
    {
        $query = DB::table('orders')->join('users', 'users.id', '=', 'orders.created_by')
            ->leftJoin('physicians as consulting_doctor', 'consulting_doctor.id', '=', 'orders.consulting_doctor_id')
            ->where('orders.admission_id', $admission)->orderByDesc('orders.id')
            ->select(
                'orders.id', 'orders.admission_id', 'orders.type', 'orders.created_at', 'users.name as created_by',
                'orders.consulting_doctor_id', 'consulting_doctor.name as consulting_doctor', 'orders.remarks',
            );

        if ($orderId !== null) {
            $query->where('orders.id', $orderId);
        }

        $orders = $query->get();
        $itemsByOrder = DB::table('order_items')
            ->leftJoin('catalog_items', 'catalog_items.id', '=', 'order_items.catalog_item_id')
            ->whereIn('order_items.order_id', $orders->pluck('id'))->orderBy('order_items.id')
            ->get([
                'order_items.order_id', 'order_items.catalog_item_id', 'order_items.name', 'order_items.code', 'order_items.unit',
                'order_items.quantity', 'order_items.frequency', 'order_items.instructions', 'order_items.dose',
                'order_items.intake_quantity', 'order_items.start_at', 'order_items.days', 'order_items.priority',
                'order_items.store', 'order_items.remarks', 'order_items.discharge_medication', 'order_items.route',
                'catalog_items.department', 'catalog_items.service_center', 'catalog_items.item_name',
            ])
            ->groupBy('order_id');

        return $orders->map(function (object $order) use ($itemsByOrder): array {
            return [
                ...((array) $order),
                'consulting_doctor_id' => $order->consulting_doctor_id === null ? null : (int) $order->consulting_doctor_id,
                'created_at' => Carbon::parse($order->created_at)->toISOString(),
                'items' => $itemsByOrder->get($order->id, collect())->map(function (object $item): array {
                    $details = (array) $item;
                    unset($details['order_id']);

                    return [
                        ...$details,
                        'quantity' => (int) $item->quantity,
                        'intake_quantity' => $item->intake_quantity === null ? null : (float) $item->intake_quantity,
                        'start_at' => ClinicalTime::iso($item->start_at),
                        'days' => $item->days === null ? null : (int) $item->days,
                        'discharge_medication' => (bool) $item->discharge_medication,
                    ];
                })->values(),
            ];
        });
    }
}
