<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Models\AdmissionTransfer;
use App\Support\ClinicalTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class DischargeController
{
    public function show(Request $request, int $admission): JsonResponse
    {
        $record = Admission::details()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);

        return $this->response($record);
    }

    public function advise(Request $request, int $admission): JsonResponse
    {
        return DB::transaction(function () use ($request, $admission): JsonResponse {
            $record = $this->lockReceivedAdmission($request, $admission);
            $details = $request->validate([
                'advice_consultant_id' => [
                    Rule::requiredIf($request->hasAny(['advice_consultant_id', 'observation'])),
                    'integer', 'min:1', Rule::exists('physicians', 'id'),
                ],
                'observation' => ['nullable', 'string', 'max:1000'],
                'discharge_now' => ['sometimes', 'boolean'],
            ]);
            $dischargeNow = (bool) ($details['discharge_now'] ?? false);
            unset($details['discharge_now']);

            if ($dischargeNow) {
                abort_if(DB::table('admission_transfers')->where('admission_id', $record->id)
                    ->where('status', AdmissionTransfer::PENDING)->exists(), 409, 'Cancel the pending transfer before discharging this patient.');

                $now = now();
                $existing = DB::table('discharge_records')->where('admission_id', $record->id)->first();
                $consultantId = $details['advice_consultant_id'] ?? $existing?->advice_consultant_id;
                $defaultTypeId = $existing?->discharge_type_id ?? DB::table('discharge_types')->orderBy('id')->value('id');

                $payload = [
                    'advice_consultant_id' => $consultantId,
                    'observation' => array_key_exists('observation', $details) ? $details['observation'] : $existing?->observation,
                    'consulting_doctor_id' => $existing?->consulting_doctor_id ?? $consultantId,
                    'discharge_type_id' => $defaultTypeId,
                    'marked_at' => $existing?->marked_at ?? $now,
                    'marked_by' => $existing?->marked_by ?? $request->user()->id,
                    'discharge_date' => $now,
                    'discharged_at' => $now,
                    'discharged_by' => $request->user()->id,
                ];

                if ($existing === null) {
                    DB::table('discharge_records')->insert($payload + [
                        'admission_id' => $record->id,
                        'advised_at' => $now,
                        'advised_by' => $request->user()->id,
                    ]);
                } else {
                    DB::table('discharge_records')->where('admission_id', $record->id)->update($payload);
                }

                $record->status = Admission::DISCHARGED;
                $record->save();

                return $this->response(Admission::details()->findOrFail($record->id));
            }

            DB::table('discharge_records')->insertOrIgnore($details + [
                'admission_id' => $record->id,
                'advised_at' => now(),
                'advised_by' => $request->user()->id,
            ]);

            return $this->response(Admission::details()->findOrFail($record->id));
        }, attempts: 3);
    }

    public function mark(Request $request, int $admission): JsonResponse
    {
        return DB::transaction(function () use ($request, $admission): JsonResponse {
            $record = $this->lockReceivedAdmission($request, $admission);
            $discharges = DB::table('discharge_records')->where('admission_id', $record->id);
            $discharge = $discharges->first();
            abort_if($discharge === null, 409, 'Save discharge advice before marking this admission for discharge.');

            $input = $request->validate([
                'consulting_doctor_id' => ['required', 'integer', 'min:1', Rule::exists('physicians', 'id')],
                'discharge_type_id' => ['required', 'integer', 'min:1', Rule::exists('discharge_types', 'id')],
                'expected_discharge_date' => ['nullable', ClinicalTime::INPUT_RULE],
                'philhealth_confirmed' => ['nullable', 'boolean'],
            ]);
            $expected = isset($input['expected_discharge_date']) ? ClinicalTime::fromInput($input['expected_discharge_date']) : null;
            if ($expected?->lessThan(Carbon::parse($record->admitted_at)->startOfMinute())) {
                throw ValidationException::withMessages([
                    'expected_discharge_date' => 'The expected date of discharge cannot be earlier than the admission date.',
                ]);
            }
            $details = [
                'consulting_doctor_id' => (int) $input['consulting_doctor_id'],
                'discharge_type_id' => (int) $input['discharge_type_id'],
                'expected_discharge_date' => $expected,
                'philhealth_confirmed' => (bool) ($input['philhealth_confirmed'] ?? false),
            ];

            if ($discharge->marked_at !== null) {
                $recordedExpected = $discharge->expected_discharge_date === null ? null : Carbon::parse($discharge->expected_discharge_date);
                abort_unless(
                    (int) $discharge->consulting_doctor_id === $details['consulting_doctor_id']
                        && (int) $discharge->discharge_type_id === $details['discharge_type_id']
                        && ($recordedExpected === null ? $expected === null : $expected?->equalTo($recordedExpected) === true)
                        && (bool) $discharge->philhealth_confirmed === $details['philhealth_confirmed'],
                    409,
                    'This admission has already been marked for discharge with different details.',
                );
            } else {
                $discharges->update($details + [
                    'marked_at' => now(),
                    'marked_by' => $request->user()->id,
                ]);
            }

            return $this->response(Admission::details()->findOrFail($record->id));
        }, attempts: 3);
    }

    public function complete(Request $request, int $admission): JsonResponse
    {
        return DB::transaction(function () use ($request, $admission): JsonResponse {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $request->user()->authorizeWard($record->ward_id);
            $discharge = DB::table('discharge_records')->where('admission_id', $record->id)->first();
            $discharged = $record->status === Admission::DISCHARGED;

            if (! $discharged) {
                abort_unless($record->status === Admission::UNDER_CARE, 409, 'Receive this patient before recording discharge.');
                abort_if($discharge?->marked_at === null, 409, 'Mark this admission for discharge before completing the discharge.');
                abort_if(DB::table('admission_transfers')->where('admission_id', $record->id)
                    ->where('status', AdmissionTransfer::PENDING)->exists(), 409, 'Cancel the pending transfer before discharging this patient.');
            }

            $details = $request->validate(['discharge_date' => ['required', ClinicalTime::INPUT_RULE]]);
            $dischargeDate = ClinicalTime::fromInput($details['discharge_date']);

            if ($discharged) {
                // A repeated save with the same date returns the recorded discharge.
                abort_unless(
                    $discharge?->discharge_date !== null && Carbon::parse($discharge->discharge_date)->equalTo($dischargeDate),
                    409, 'This admission has already been discharged.',
                );

                return $this->response(Admission::details()->findOrFail($record->id));
            }

            ClinicalTime::ensureBetween('discharge_date', $dischargeDate, $record->admitted_at, 'discharge date', 'admission date');

            DB::table('discharge_records')->where('admission_id', $record->id)->update([
                'discharge_date' => $dischargeDate,
                'discharged_at' => now(),
                'discharged_by' => $request->user()->id,
            ]);
            $record->status = Admission::DISCHARGED;
            $record->save();

            return $this->response(Admission::details()->findOrFail($record->id));
        }, attempts: 3);
    }

    private function lockReceivedAdmission(Request $request, int $admission): Admission
    {
        $record = Admission::query()->lockForUpdate()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);
        abort_if($record->status === Admission::DISCHARGED, 409, 'This patient has already been discharged.');
        abort_unless($record->status === Admission::UNDER_CARE, 409, 'Receive this patient before recording discharge.');

        return $record;
    }

    private function response(Admission $record): JsonResponse
    {
        $underCare = $record->status === Admission::UNDER_CARE;
        $hasRecord = $underCare || $record->status === Admission::DISCHARGED;

        return response()->json([
            'admission' => $record->payload(),
            'discharge' => $hasRecord ? $this->discharge($record->id) : null,
            'physicians' => $underCare ? DB::table('physicians')->orderBy('name')->get(['id', 'name']) : [],
            'discharge_types' => $underCare ? DB::table('discharge_types')->orderBy('name')->get(['id', 'name']) : [],
        ])->header('Cache-Control', 'no-store');
    }

    private function discharge(int $admission): ?array
    {
        $record = DB::table('discharge_records as discharge')
            ->join('users as adviser', 'adviser.id', '=', 'discharge.advised_by')
            ->leftJoin('users as marker', 'marker.id', '=', 'discharge.marked_by')
            ->leftJoin('physicians as advice_consultant', 'advice_consultant.id', '=', 'discharge.advice_consultant_id')
            ->leftJoin('physicians', 'physicians.id', '=', 'discharge.consulting_doctor_id')
            ->leftJoin('discharge_types', 'discharge_types.id', '=', 'discharge.discharge_type_id')
            ->leftJoin('users as discharger', 'discharger.id', '=', 'discharge.discharged_by')
            ->where('discharge.admission_id', $admission)
            ->first([
                'discharge.advised_at', 'adviser.name as advised_by',
                'discharge.advice_consultant_id', 'advice_consultant.name as advice_consultant_name', 'discharge.observation',
                'discharge.marked_at', 'marker.name as marked_by',
                'discharge.consulting_doctor_id', 'physicians.name as consulting_doctor_name',
                'discharge.discharge_type_id', 'discharge_types.name as discharge_type_name',
                'discharge.expected_discharge_date', 'discharge.philhealth_confirmed',
                'discharge.discharge_date', 'discharge.discharged_at', 'discharger.name as discharged_by',
            ]);

        if ($record === null) {
            return null;
        }

        return [
            ...((array) $record),
            'advised_at' => Carbon::parse($record->advised_at)->toISOString(),
            'marked_at' => ClinicalTime::iso($record->marked_at),
            'expected_discharge_date' => ClinicalTime::iso($record->expected_discharge_date),
            'philhealth_confirmed' => (bool) $record->philhealth_confirmed,
            'discharge_date' => ClinicalTime::iso($record->discharge_date),
            'discharged_at' => ClinicalTime::iso($record->discharged_at),
        ];
    }
}
