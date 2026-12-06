<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Support\ClinicalTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Save As Draft on the order entry screen. A draft keeps unsent order lines for the staff member who saved it;
 * it is not an order, and saving the order removes it.
 */
class OrderDraftController
{
    private const TYPES = ['diagnostic', 'drug', 'supply'];

    /** Fields kept for each draft line. Values are kept as entered: the order is validated when it is saved. */
    private const LINE_FIELDS = [
        'catalog_item_id', 'quantity', 'frequency', 'custom_frequency', 'dose', 'intake', 'start_date', 'days',
        'priority', 'instructions', 'store', 'remarks', 'discharge_medication', 'route',
    ];

    private const MAX_BYTES = 65535;

    public function show(Request $request, int $admission): JsonResponse
    {
        $this->authorize($request, $admission);

        return $this->response($admission, $request->user()->id);
    }

    public function update(Request $request, int $admission): JsonResponse
    {
        $record = $this->authorize($request, $admission);
        abort_unless($record->status === Admission::UNDER_CARE, 409, 'Drafts can be saved only for patients under IP care.');

        $request->validate([
            'payload' => ['required', 'array'],
            'payload.consulting_doctor_id' => ['nullable', 'integer', 'min:1'],
            'payload.remarks' => ['nullable', 'string', 'max:500'],
            'payload.lines' => ['required', 'array:'.implode(',', self::TYPES)],
            'payload.lines.*' => ['array', 'list', 'max:50'],
            'payload.lines.*.*' => ['array'],
            'payload.lines.*.*.catalog_item_id' => ['required', 'integer', 'min:1'],
        ]);
        $input = $request->input('payload');

        $lines = [];
        foreach (self::TYPES as $type) {
            $lines[$type] = array_map(fn (array $line): array => $this->line($line), $input['lines'][$type] ?? []);
        }

        $payload = json_encode([
            'consulting_doctor_id' => $input['consulting_doctor_id'] ?? null,
            'remarks' => $input['remarks'] ?? null,
            'lines' => $lines,
        ], JSON_THROW_ON_ERROR);
        if (strlen($payload) > self::MAX_BYTES) {
            throw ValidationException::withMessages(['payload' => 'This draft is too large to save. Save the order or remove some lines.']);
        }

        DB::table('order_drafts')->upsert([[
            'admission_id' => $admission,
            'user_id' => $request->user()->id,
            'payload' => $payload,
            'updated_at' => now(),
        ]], ['admission_id', 'user_id'], ['payload', 'updated_at']);

        return $this->response($admission, $request->user()->id);
    }

    public function destroy(Request $request, int $admission): Response
    {
        $this->authorize($request, $admission);
        DB::table('order_drafts')->where('admission_id', $admission)->where('user_id', $request->user()->id)->delete();

        return response()->noContent();
    }

    /**
     * Keep the known fields of a draft line that hold a single value, shortening long text.
     */
    private function line(array $line): array
    {
        $kept = [];
        foreach (self::LINE_FIELDS as $field) {
            if (! array_key_exists($field, $line)) {
                continue;
            }
            $value = $line[$field];
            if (is_string($value)) {
                $kept[$field] = mb_substr($value, 0, 500);
            } elseif ($value === null || is_scalar($value)) {
                $kept[$field] = $value;
            }
        }

        return $kept;
    }

    private function authorize(Request $request, int $admission): Admission
    {
        $record = Admission::query()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);

        return $record;
    }

    private function response(int $admission, int $user): JsonResponse
    {
        $draft = DB::table('order_drafts')->where('admission_id', $admission)->where('user_id', $user)->first(['payload', 'updated_at']);

        return response()->json(['draft' => $draft === null ? null : [
            'payload' => json_decode($draft->payload, true, 16, JSON_THROW_ON_ERROR),
            'updated_at' => ClinicalTime::iso($draft->updated_at),
        ]])->header('Cache-Control', 'no-store');
    }
}
