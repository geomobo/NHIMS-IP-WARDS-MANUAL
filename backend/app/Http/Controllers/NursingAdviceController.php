<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Nursing Advice column of the Patient List: a doctor's instructions to the ward nurses for one admission. */
class NursingAdviceController
{
    public function index(Request $request, int $admission): JsonResponse
    {
        $record = Admission::details()->findOrFail($admission);
        $request->user()->authorizeWard($record->ward_id);
        $canAdvise = $record->status === Admission::UNDER_CARE;

        return response()->json([
            'admission' => $record->payload(),
            'advices' => $this->advices($admission),
            'discharge_remarks' => $this->dischargeRemarks($admission),
            'physicians' => $canAdvise ? DB::table('physicians')->orderBy('name')->get(['id', 'name']) : [],
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();
        $admissionRecord = Admission::query()->findOrFail($admission);
        $user->authorizeWard($admissionRecord->ward_id);
        $this->ensureUnderCare($admissionRecord);

        $payload = $request->validate([
            'request_key' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
            'physician_id' => ['required', 'integer', 'min:1', Rule::exists('physicians', 'id')],
            'advice' => ['required', 'string', 'max:1000'],
        ]);
        $details = ['physician_id' => (int) $payload['physician_id'], 'advice' => $payload['advice']];
        $fingerprint = hash('sha256', json_encode($details, JSON_THROW_ON_ERROR));

        $result = DB::transaction(function () use ($admission, $user, $payload, $details, $fingerprint): array {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard($record->ward_id);
            $this->ensureUnderCare($record);

            // A repeated save with the same request key returns the advice it saved.
            $prior = DB::table('nursing_advices')->where('admission_id', $admission)
                ->where('request_key', $payload['request_key'])->first(['id', 'request_fingerprint']);
            if ($prior) {
                abort_unless(hash_equals($prior->request_fingerprint, $fingerprint), 409,
                    'This nursing advice request was already used with different details.');

                return ['advice' => $this->advices($admission, $prior->id)->first(), 'created' => false];
            }

            $adviceId = DB::table('nursing_advices')->insertGetId($details + [
                'admission_id' => $record->id,
                'request_key' => $payload['request_key'],
                'request_fingerprint' => $fingerprint,
                'created_by' => $user->id,
                'created_at' => now(),
            ]);

            return ['advice' => $this->advices($admission, $adviceId)->first(), 'created' => true];
        }, attempts: 3);

        return response()->json(['advice' => $result['advice']], $result['created'] ? 201 : 200)
            ->header('Cache-Control', 'no-store');
    }

    private function ensureUnderCare(Admission $admission): void
    {
        abort_if($admission->status === Admission::DISCHARGED, 409, 'This patient has already been discharged.');
        abort_unless($admission->status === Admission::UNDER_CARE, 409, 'Receive this patient before adding nursing advice.');
    }

    /** The admission's nursing advice, newest first, or the one with the given ID. */
    private function advices(int $admission, ?int $adviceId = null): Collection
    {
        return DB::table('nursing_advices as advice')
            ->join('physicians', 'physicians.id', '=', 'advice.physician_id')
            ->join('users', 'users.id', '=', 'advice.created_by')
            ->where('advice.admission_id', $admission)
            ->when($adviceId !== null, fn ($query) => $query->where('advice.id', $adviceId))
            ->orderByDesc('advice.created_at')->orderByDesc('advice.id')
            ->get([
                'advice.id', 'advice.advice', 'advice.physician_id', 'physicians.name as physician',
                'users.name as created_by', 'advice.created_at',
            ])
            ->map(fn (object $advice): array => [
                ...((array) $advice),
                'id' => (int) $advice->id,
                'physician_id' => (int) $advice->physician_id,
                'created_at' => Carbon::parse($advice->created_at)->toISOString(),
            ]);
    }

    private function dischargeRemarks(int $admission): ?array
    {
        $record = DB::table('discharge_records as discharge')
            ->leftJoin('physicians as consultant', 'consultant.id', '=', 'discharge.advice_consultant_id')
            ->leftJoin('users as discharger', 'discharger.id', '=', 'discharge.discharged_by')
            ->leftJoin('users as adviser', 'adviser.id', '=', 'discharge.advised_by')
            ->where('discharge.admission_id', $admission)
            ->whereNotNull('discharge.observation')
            ->first([
                'discharge.observation',
                'consultant.name as consultant',
                'discharge.discharged_at',
                'discharge.advised_at',
                'discharger.name as discharged_by',
                'adviser.name as advised_by',
            ]);

        if ($record === null || trim((string) $record->observation) === '') {
            return null;
        }

        $recordedAt = $record->discharged_at ?? $record->advised_at;

        return [
            'remarks' => $record->observation,
            'consultant' => $record->consultant,
            'recorded_by' => $record->discharged_by ?? $record->advised_by,
            'recorded_at' => $recordedAt ? Carbon::parse($recordedAt)->toISOString() : null,
        ];
    }
}
