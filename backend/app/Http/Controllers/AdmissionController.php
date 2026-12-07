<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Support\Beds;
use App\Support\ClinicalTime;
use App\Support\Search;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdmissionController
{
    /** Search Criteria fields that match part of a value, and the column each one searches. */
    private const CRITERIA = [
        'name' => 'patients.name',
        'patient_number' => 'patients.patient_number',
        'admission_number' => 'admissions.admission_number',
        'bed' => 'admissions.bed',
        'consultant' => 'consultant.name',
    ];

    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);

        return $this->list($request, [$ward]);
    }

    /**
     * Patient List for one Service Center (ward), or for every ward assigned to the staff member.
     */
    public function search(Request $request): JsonResponse
    {
        $user = $request->user();
        $ward = $request->validate(['ward' => ['nullable', 'integer', 'min:1']])['ward'] ?? null;

        if ($ward !== null) {
            $user->authorizeWard((int) $ward);
        }

        return $this->list($request, $ward !== null ? [(int) $ward] : $user->wards()->pluck('wards.id')->all());
    }

    /**
     * @param  list<int>  $wards
     */
    private function list(Request $request, array $wards): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in([
                Admission::READY, Admission::UNDER_CARE, Admission::MARKED_FOR_DISCHARGE, Admission::DISCHARGED,
            ])],
            'active' => ['nullable', Rule::in(['active', 'inactive'])],
            'search' => ['nullable', 'string', 'max:100'],
            ...array_map(fn () => ['nullable', 'string', 'max:100'], self::CRITERIA),
        ]);
        $status = $filters['status'] ?? null;
        $active = $filters['active'] ?? null;

        $admissions = Admission::details()->whereIn('admissions.ward_id', $wards);

        if ($status === Admission::MARKED_FOR_DISCHARGE) {
            $admissions->where('admissions.status', Admission::UNDER_CARE)->whereNotNull('discharge.marked_at');
        } elseif ($status !== null) {
            $admissions->where('admissions.status', $status);
        }

        // Active admissions still hold a bed and inactive ones are discharged. Without either filter, list the active ones.
        if ($active === 'inactive') {
            $admissions->where('admissions.status', Admission::DISCHARGED);
        } elseif ($active === 'active' || $status === null) {
            $admissions->whereIn('admissions.status', Admission::ACTIVE);
        }

        Search::apply($admissions, $filters['search'] ?? null, [
            'patients.name', 'patients.patient_number', 'admissions.admission_number', 'admissions.bed',
        ]);
        foreach (self::CRITERIA as $field => $column) {
            Search::apply($admissions, $filters[$field] ?? null, [$column]);
        }

        if ($status === Admission::DISCHARGED || $active === 'inactive') {
            // Discharges accumulate without bound: list the most recent, and let search reach older records.
            $admissions->orderByDesc('discharge.discharge_date')->limit(200);
        }

        return response()->json([
            'admissions' => $admissions->orderByDesc('admissions.admitted_at')->orderBy('admissions.id')
                ->get()->map(fn (Admission $admission) => $admission->payload()),
        ])->header('Cache-Control', 'no-store');
    }

    public function assignBed(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();

        $updated = DB::transaction(function () use ($request, $user, $admission) {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard($record->ward_id);

            abort_unless($record->status === Admission::READY, 409, 'Only pending admissions can be assigned a bed here.');
            $details = $request->validate([
                'ward_id' => ['sometimes', 'required', 'integer', 'min:1'],
                'bed' => ['required', 'string', 'max:40'],
            ]);
            $targetWard = isset($details['ward_id']) ? (int) $details['ward_id'] : $record->ward_id;
            $user->authorizeWard($targetWard);

            Beds::reserve($targetWard, $details['bed'], $record->id);

            $record->ward_id = $targetWard;
            $record->bed = $details['bed'];
            $record->save();

            return Admission::details()->findOrFail($record->id)->payload();
        }, attempts: 3);

        return response()->json(['admission' => $updated])->header('Cache-Control', 'no-store');
    }

    public function receive(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();

        $received = DB::transaction(function () use ($request, $user, $admission) {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard($record->ward_id);

            abort_unless($record->status === Admission::READY, 409, 'This admission has already been received.');
            $details = $request->validate([
                'payment_type' => ['sometimes', 'required', 'string', Rule::in([Admission::DEFAULT_PAYMENT_TYPE])],
                'received_date' => ['sometimes', 'required', ClinicalTime::INPUT_RULE],
                'billing_type' => ['sometimes', 'required', 'string', Rule::in([Admission::DEFAULT_BILLING_TYPE])],
                'ward_id' => ['sometimes', 'required', 'integer', 'min:1'],
                'bed' => ['sometimes', 'required', 'string', 'max:40'],
            ]);
            $targetWard = isset($details['ward_id']) ? (int) $details['ward_id'] : $record->ward_id;
            $user->authorizeWard($targetWard);
            if (isset($details['bed'])) {
                Beds::reserve($targetWard, $details['bed'], $record->id);
                $record->ward_id = $targetWard;
                $record->bed = $details['bed'];
            }
            $recordedAt = now();
            $receivedDate = $recordedAt;
            if (isset($details['received_date'])) {
                $receivedDate = ClinicalTime::fromInput($details['received_date']);
                ClinicalTime::ensureBetween('received_date', $receivedDate, $record->admitted_at, 'received date', 'admission date');
            }

            $record->status = Admission::UNDER_CARE;
            $record->save();

            DB::table('admission_events')->insert([
                'admission_id' => $record->id,
                'event' => 'received',
                'staff_id' => $user->id,
                'occurred_at' => $recordedAt,
                'payment_type' => $details['payment_type'] ?? Admission::DEFAULT_PAYMENT_TYPE,
                'received_date' => $receivedDate,
                'billing_type' => $details['billing_type'] ?? Admission::DEFAULT_BILLING_TYPE,
            ]);

            return Admission::details()->findOrFail($record->id)->payload();
        }, attempts: 3);

        return response()->json(['admission' => $received])->header('Cache-Control', 'no-store');
    }
}
