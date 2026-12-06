<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Models\AdmissionRequest;
use App\Support\Beds;
use App\Support\ClinicalTime;
use App\Support\Search;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdmissionRequestController
{
    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);
        return $this->listForWards($request, [$ward]);
    }

    public function all(Request $request): JsonResponse
    {
        $wards = $request->user()->wards()->pluck('wards.id')->all();
        return $this->listForWards($request, $wards);
    }

    /**
     * @param  list<int>  $wards
     */
    private function listForWards(Request $request, array $wards): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in([AdmissionRequest::PENDING, AdmissionRequest::ADMITTED, AdmissionRequest::CANCELLED])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $requests = $this->query()->whereIn('requests.ward_id', $wards);
        if (isset($filters['status'])) {
            $requests->where('requests.status', $filters['status']);
        }
        Search::apply($requests, $filters['search'] ?? null, [
            'patients.name', 'patients.patient_number', 'requests.request_number',
        ]);

        return response()->json([
            'requests' => $requests->orderByDesc('requests.requested_at')->orderByDesc('requests.id')->limit(200)
                ->get()->map(fn (object $row) => $this->payload($row)),
            'physicians' => DB::table('physicians')->orderBy('name')->get(['id', 'name']),
            'admission_types' => DB::table('admission_types')->orderBy('name')->get(['id', 'name']),
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $details = $request->validate([
            'patient_id' => ['required', 'integer', 'min:1', Rule::exists('patients', 'id')],
            'ward_id' => ['required', 'integer', 'min:1'],
            'physician_id' => ['required', 'integer', 'min:1', Rule::exists('physicians', 'id')],
            'admission_type_id' => ['required', 'integer', 'min:1', Rule::exists('admission_types', 'id')],
            'reason' => ['required', 'string', 'max:500'],
            'remarks' => ['nullable', 'string', 'max:1000'],
            'request_key' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
        ]);
        $user->authorizeWard((int) $details['ward_id']);

        $fields = [
            'patient_id' => (int) $details['patient_id'],
            'ward_id' => (int) $details['ward_id'],
            'physician_id' => (int) $details['physician_id'],
            'admission_type_id' => (int) $details['admission_type_id'],
            'reason' => $details['reason'],
            'remarks' => $details['remarks'] ?? null,
        ];
        $fingerprint = hash('sha256', json_encode($fields, JSON_THROW_ON_ERROR));

        $result = DB::transaction(function () use ($user, $details, $fields, $fingerprint): array {
            // Requests for the same patient wait here, so the checks below see committed requests.
            DB::table('patients')->where('id', $fields['patient_id'])->lockForUpdate()->first(['id']);

            $prior = DB::table('admission_requests')->where('requested_by', $user->id)
                ->where('request_key', $details['request_key'])->first(['id', 'request_fingerprint']);
            if ($prior !== null) {
                abort_unless(hash_equals($prior->request_fingerprint, $fingerprint), 409,
                    'This admission request was already submitted with different details.');

                return ['request' => $this->find($prior->id), 'created' => false];
            }

            abort_if($this->hasActiveAdmission($fields['patient_id']), 409, 'This patient is already admitted.');
            abort_if(DB::table('admission_requests')->where('patient_id', $fields['patient_id'])
                ->where('status', AdmissionRequest::PENDING)->exists(), 409, 'This patient already has a pending admission request.');

            $id = DB::table('admission_requests')->insertGetId($fields + [
                'request_number' => 'TMP-'.Str::ulid(),
                'status' => AdmissionRequest::PENDING,
                'request_key' => $details['request_key'],
                'request_fingerprint' => $fingerprint,
                'requested_by' => $user->id,
                'requested_at' => now(),
            ]);
            DB::table('admission_requests')->where('id', $id)->update([
                'request_number' => sprintf('AR-%s-%05d', now('Asia/Manila')->format('ym'), $id),
            ]);

            return ['request' => $this->find($id), 'created' => true];
        }, attempts: 3);

        return response()->json(['request' => $result['request']], $result['created'] ? 201 : 200)
            ->header('Cache-Control', 'no-store');
    }

    public function cancel(Request $request, int $admissionRequest): JsonResponse
    {
        $user = $request->user();

        $cancelled = DB::transaction(function () use ($request, $user, $admissionRequest): array {
            $record = $this->lock($admissionRequest);
            $user->authorizeWard((int) $record->ward_id);
            $details = $request->validate(['reason' => ['nullable', 'string', 'max:500']]);

            if ($record->status === AdmissionRequest::PENDING) {
                DB::table('admission_requests')->where('id', $record->id)->update([
                    'status' => AdmissionRequest::CANCELLED,
                    'cancelled_by' => $user->id,
                    'cancelled_at' => now(),
                    'cancel_reason' => $details['reason'] ?? null,
                ]);
            } else {
                abort_unless($record->status === AdmissionRequest::CANCELLED, 409, 'This admission request has already been admitted.');
            }

            return $this->find($record->id);
        }, attempts: 3);

        return response()->json(['request' => $cancelled])->header('Cache-Control', 'no-store');
    }

    public function admit(Request $request, int $admissionRequest): JsonResponse
    {
        $user = $request->user();

        $result = DB::transaction(function () use ($request, $user, $admissionRequest): array {
            $record = $this->lock($admissionRequest);
            $ward = (int) $record->ward_id;
            $user->authorizeWard($ward);
            $details = $request->validate([
                'bed' => ['required', 'string', 'max:40'],
                'admitted_date' => ['required', ClinicalTime::INPUT_RULE],
            ]);

            if ($record->status === AdmissionRequest::ADMITTED) {
                $admission = Admission::details()->findOrFail($record->admission_id);
                abort_unless($admission->bed === $details['bed'], 409, 'This admission request has already been admitted.');

                return ['created' => false, 'request' => $this->find($record->id), 'admission' => $admission->payload()];
            }
            abort_unless($record->status === AdmissionRequest::PENDING, 409, 'This admission request was cancelled.');

            $admittedAt = ClinicalTime::fromInput($details['admitted_date']);
            ClinicalTime::ensureBetween('admitted_date', $admittedAt, $record->requested_at, 'admission date', 'admission request');

            DB::table('patients')->where('id', $record->patient_id)->lockForUpdate()->first(['id']);
            abort_if($this->hasActiveAdmission((int) $record->patient_id), 409, 'This patient is already admitted.');
            Beds::reserve($ward, $details['bed']);

            $now = now();
            $admission = DB::table('admissions')->insertGetId([
                'patient_id' => $record->patient_id,
                'ward_id' => $ward,
                'admission_number' => 'TMP-'.Str::ulid(),
                'bed' => $details['bed'],
                'admitted_at' => $admittedAt,
                'status' => Admission::READY,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('admissions')->where('id', $admission)->update([
                'admission_number' => sprintf('ADM-%s-%05d', $admittedAt->setTimezone('Asia/Manila')->format('ym'), $admission),
            ]);
            DB::table('admission_events')->insert([
                'admission_id' => $admission,
                'event' => 'admitted',
                'staff_id' => $user->id,
                'occurred_at' => $now,
            ]);
            DB::table('admission_requests')->where('id', $record->id)->update([
                'status' => AdmissionRequest::ADMITTED,
                'admission_id' => $admission,
            ]);

            return [
                'created' => true,
                'request' => $this->find($record->id),
                'admission' => Admission::details()->findOrFail($admission)->payload(),
            ];
        }, attempts: 3);

        return response()->json(['request' => $result['request'], 'admission' => $result['admission']], $result['created'] ? 201 : 200)
            ->header('Cache-Control', 'no-store');
    }

    private function hasActiveAdmission(int $patient): bool
    {
        return DB::table('admissions')->where('patient_id', $patient)->whereIn('status', Admission::ACTIVE)->exists();
    }

    private function lock(int $admissionRequest): object
    {
        $record = DB::table('admission_requests')->where('id', $admissionRequest)->lockForUpdate()->first();
        abort_if($record === null, 404, 'Admission request not found.');

        return $record;
    }

    private function find(int $admissionRequest): array
    {
        return $this->payload($this->query()->where('requests.id', $admissionRequest)->first());
    }

    private function query(): Builder
    {
        return DB::table('admission_requests as requests')
            ->join('patients', 'patients.id', '=', 'requests.patient_id')
            ->join('wards', 'wards.id', '=', 'requests.ward_id')
            ->join('physicians', 'physicians.id', '=', 'requests.physician_id')
            ->join('admission_types', 'admission_types.id', '=', 'requests.admission_type_id')
            ->join('users as requester', 'requester.id', '=', 'requests.requested_by')
            ->leftJoin('users as canceller', 'canceller.id', '=', 'requests.cancelled_by')
            ->leftJoin('admissions', 'admissions.id', '=', 'requests.admission_id')
            ->select(
                'requests.id', 'requests.request_number', 'requests.status',
                'requests.patient_id', 'patients.name as patient_name', 'patients.patient_number',
                'requests.ward_id', 'wards.name as ward_name',
                'requests.physician_id', 'physicians.name as physician_name',
                'requests.admission_type_id', 'admission_types.name as admission_type',
                'requests.reason', 'requests.remarks', 'requests.requested_at', 'requester.name as requested_by',
                'requests.cancelled_at', 'canceller.name as cancelled_by', 'requests.cancel_reason',
                'requests.admission_id', 'admissions.admission_number', 'admissions.bed',
                'admissions.status as admission_status',
            );
    }

    private function payload(object $row): array
    {
        return [
            ...((array) $row),
            'requested_at' => ClinicalTime::iso($row->requested_at),
            'cancelled_at' => ClinicalTime::iso($row->cancelled_at),
        ];
    }
}
