<?php

namespace App\Http\Controllers;

use App\Models\Admission;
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
        'Once', 'Daily', 'Twice daily', 'Three times daily', 'Four times daily', 'As needed',
    ];

    public function index(Request $request, int $admission): JsonResponse
    {
        $record = Admission::details()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);
        $canOrder = $record->status === Admission::UNDER_CARE;

        return response()->json([
            'admission' => $record->payload(),
            'orders' => $canOrder ? $this->orders($admission) : [],
            'catalog' => $canOrder ? DB::table('catalog_items')->where('active', true)->orderBy('name')
                ->get(['id', 'type', 'code', 'name', 'unit', 'department', 'service_center']) : [],
            'frequency_options' => $canOrder ? self::FREQUENCY_OPTIONS : [],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();
        $admissionRecord = Admission::query()->findOrFail($admission);
        $user->authorizeWard($admissionRecord->ward_id);
        $this->ensureUnderCare($admissionRecord);

        $type = $request->input('type');
        $payload = $request->validate([
            'type' => ['required', Rule::in(self::TYPES)],
            'request_key' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:50'],
            'items.*' => ['required', 'array:catalog_item_id,quantity,frequency,instructions'],
            'items.*.catalog_item_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => [Rule::requiredIf(in_array($type, ['drug', 'supply'], true)), 'nullable', 'integer', 'between:1,100000'],
            'items.*.frequency' => [Rule::requiredIf($type === 'drug'), Rule::prohibitedIf($type !== 'drug'), 'nullable', 'string', 'max:100'],
            'items.*.instructions' => [Rule::prohibitedIf($type !== 'drug'), 'nullable', 'string', 'max:500'],
        ]);
        $items = collect($payload['items'])->map(fn (array $item) => [
            'catalog_item_id' => (int) $item['catalog_item_id'],
            'quantity' => $payload['type'] === 'diagnostic' ? 1 : (int) $item['quantity'],
            'frequency' => $item['frequency'] ?? null,
            'instructions' => $item['instructions'] ?? null,
        ]);
        $fingerprint = hash('sha256', json_encode([$payload['type'], $items->sortBy('catalog_item_id')->values()], JSON_THROW_ON_ERROR));

        $result = DB::transaction(function () use ($admission, $user, $payload, $items, $fingerprint): array {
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

            $orderId = DB::table('orders')->insertGetId([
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

    private function ensureUnderCare(Admission $admission): void
    {
        abort_unless($admission->status === Admission::UNDER_CARE, 409, 'Receive this patient before creating an order.');
    }

    private function orders(int $admission, ?int $orderId = null): Collection
    {
        $query = DB::table('orders')->join('users', 'users.id', '=', 'orders.created_by')
            ->where('orders.admission_id', $admission)->orderByDesc('orders.id')
            ->select('orders.id', 'orders.admission_id', 'orders.type', 'orders.created_at', 'users.name as created_by');

        if ($orderId !== null) {
            $query->where('orders.id', $orderId);
        }

        $orders = $query->get();
        $itemsByOrder = DB::table('order_items')->whereIn('order_id', $orders->pluck('id'))->orderBy('id')
            ->get(['order_id', 'catalog_item_id', 'name', 'code', 'unit', 'quantity', 'frequency', 'instructions'])
            ->groupBy('order_id');

        return $orders->map(function (object $order) use ($itemsByOrder): array {
            return [
                ...((array) $order),
                'created_at' => Carbon::parse($order->created_at)->toISOString(),
                'items' => $itemsByOrder->get($order->id, collect())->map(function (object $item): array {
                    $details = (array) $item;
                    unset($details['order_id']);

                    return $details;
                }),
            ];
        });
    }
}
