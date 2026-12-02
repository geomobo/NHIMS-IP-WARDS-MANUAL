<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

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
            DB::table('discharge_records')->insertOrIgnore([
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

            $details = $request->validate([
                'consulting_doctor_id' => ['required', 'integer', 'min:1', Rule::exists('physicians', 'id')],
                'discharge_type_id' => ['required', 'integer', 'min:1', Rule::exists('discharge_types', 'id')],
            ]);

            if ($discharge->marked_at !== null) {
                abort_unless(
                    (int) $discharge->consulting_doctor_id === (int) $details['consulting_doctor_id']
                        && (int) $discharge->discharge_type_id === (int) $details['discharge_type_id'],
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

    private function lockReceivedAdmission(Request $request, int $admission): Admission
    {
        $record = Admission::query()->lockForUpdate()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);
        abort_unless($record->status === Admission::UNDER_CARE, 409, 'Receive this patient before recording discharge.');

        return $record;
    }

    private function response(Admission $record): JsonResponse
    {
        $underCare = $record->status === Admission::UNDER_CARE;

        return response()->json([
            'admission' => $record->payload(),
            'discharge' => $underCare ? $this->discharge($record->id) : null,
            'physicians' => $underCare ? DB::table('physicians')->orderBy('name')->get(['id', 'name']) : [],
            'discharge_types' => $underCare ? DB::table('discharge_types')->orderBy('name')->get(['id', 'name']) : [],
        ])->header('Cache-Control', 'no-store');
    }

    private function discharge(int $admission): ?array
    {
        $record = DB::table('discharge_records as discharge')
            ->join('users as adviser', 'adviser.id', '=', 'discharge.advised_by')
            ->leftJoin('users as marker', 'marker.id', '=', 'discharge.marked_by')
            ->leftJoin('physicians', 'physicians.id', '=', 'discharge.consulting_doctor_id')
            ->leftJoin('discharge_types', 'discharge_types.id', '=', 'discharge.discharge_type_id')
            ->where('discharge.admission_id', $admission)
            ->first([
                'discharge.advised_at', 'adviser.name as advised_by',
                'discharge.marked_at', 'marker.name as marked_by',
                'discharge.consulting_doctor_id', 'physicians.name as consulting_doctor_name',
                'discharge.discharge_type_id', 'discharge_types.name as discharge_type_name',
            ]);

        if ($record === null) {
            return null;
        }

        return [
            ...((array) $record),
            'advised_at' => Carbon::parse($record->advised_at)->toISOString(),
            'marked_at' => $record->marked_at !== null ? Carbon::parse($record->marked_at)->toISOString() : null,
        ];
    }
}
