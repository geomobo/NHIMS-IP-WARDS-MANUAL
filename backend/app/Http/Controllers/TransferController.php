<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Models\AdmissionTransfer;
use App\Support\Beds;
use App\Support\ClinicalTime;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TransferController
{
    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);
        $pending = fn (string $column) => $this->rows($this->query()->where("transfers.$column", $ward)
            ->where('transfers.status', AdmissionTransfer::PENDING)->orderBy('transfers.requested_at')->orderBy('transfers.id'));

        return response()->json([
            'incoming' => $pending('to_ward_id'),
            'outgoing' => $pending('from_ward_id'),
            'history' => $this->rows($this->query()
                ->where(fn (Builder $query) => $query->where('transfers.from_ward_id', $ward)->orWhere('transfers.to_ward_id', $ward))
                ->where('transfers.status', '<>', AdmissionTransfer::PENDING)->orderByDesc('transfers.id')->limit(20)),
            'wards' => DB::table('wards')->orderBy('name')->get(['id', 'name']),
        ])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();

        $result = DB::transaction(function () use ($request, $user, $admission): array {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard((int) $record->ward_id);
            $details = $request->validate([
                'to_ward_id' => ['required', 'integer', 'min:1', Rule::exists('wards', 'id')],
                'reason' => ['required', 'string', 'max:500'],
            ]);

            abort_unless($record->status === Admission::UNDER_CARE, 409, 'Only patients under IP care can be transferred.');
            abort_if(DB::table('discharge_records')->where('admission_id', $record->id)->whereNotNull('marked_at')->exists(),
                409, 'This admission is marked for discharge and cannot be transferred.');

            $pending = DB::table('admission_transfers')->where('admission_id', $record->id)
                ->where('status', AdmissionTransfer::PENDING)->first(['id', 'to_ward_id', 'reason']);
            if ($pending !== null) {
                abort_unless((int) $pending->to_ward_id === (int) $details['to_ward_id'] && $pending->reason === $details['reason'],
                    409, 'This admission already has a pending transfer.');

                return ['created' => false, 'transfer' => $this->find($pending->id)];
            }

            $transfer = DB::table('admission_transfers')->insertGetId([
                'admission_id' => $record->id,
                'from_ward_id' => $record->ward_id,
                'from_bed' => $record->bed,
                'to_ward_id' => (int) $details['to_ward_id'],
                'reason' => $details['reason'],
                'status' => AdmissionTransfer::PENDING,
                'requested_by' => $user->id,
                'requested_at' => now(),
            ]);

            return ['created' => true, 'transfer' => $this->find($transfer)];
        }, attempts: 3);

        return response()->json(['transfer' => $result['transfer']], $result['created'] ? 201 : 200)
            ->header('Cache-Control', 'no-store');
    }

    public function accept(Request $request, int $transfer): JsonResponse
    {
        $user = $request->user();

        $result = DB::transaction(function () use ($request, $user, $transfer): array {
            $record = $this->lock($transfer);
            $ward = (int) $record->to_ward_id;
            $user->authorizeWard($ward);
            $details = $request->validate(['bed' => ['required', 'string', 'max:40']]);

            if ($record->status === AdmissionTransfer::COMPLETED) {
                abort_unless($record->to_bed === $details['bed'], 409, 'This transfer has already been completed.');

                return $this->accepted($record->id, (int) $record->admission_id);
            }
            abort_unless($record->status === AdmissionTransfer::PENDING, 409, 'This transfer was cancelled.');

            $admission = Admission::query()->lockForUpdate()->findOrFail($record->admission_id);
            abort_unless(
                $admission->status === Admission::UNDER_CARE && (int) $admission->ward_id === (int) $record->from_ward_id,
                409, 'This patient can no longer be transferred.',
            );
            if ((int) $admission->ward_id === $ward && $admission->bed === $details['bed']) {
                throw ValidationException::withMessages(['bed' => 'Choose a different bed for this transfer.']);
            }
            Beds::reserve($ward, $details['bed'], $admission->id);

            $admission->ward_id = $ward;
            $admission->bed = $details['bed'];
            $admission->save();
            DB::table('admission_transfers')->where('id', $record->id)->update([
                'status' => AdmissionTransfer::COMPLETED,
                'to_bed' => $details['bed'],
                'completed_by' => $user->id,
                'completed_at' => now(),
            ]);

            return $this->accepted($record->id, $admission->id);
        }, attempts: 3);

        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    public function cancel(Request $request, int $transfer): JsonResponse
    {
        $user = $request->user();

        $cancelled = DB::transaction(function () use ($user, $transfer): array {
            $record = $this->lock($transfer);
            // The sending ward can withdraw the transfer, and the receiving ward can decline it.
            $user->authorizeWard((int) $record->from_ward_id, (int) $record->to_ward_id);

            if ($record->status === AdmissionTransfer::PENDING) {
                DB::table('admission_transfers')->where('id', $record->id)->update([
                    'status' => AdmissionTransfer::CANCELLED,
                    'cancelled_by' => $user->id,
                    'cancelled_at' => now(),
                ]);
            } else {
                abort_unless($record->status === AdmissionTransfer::CANCELLED, 409, 'This transfer has already been completed.');
            }

            return $this->find($record->id);
        }, attempts: 3);

        return response()->json(['transfer' => $cancelled])->header('Cache-Control', 'no-store');
    }

    private function accepted(int $transfer, int $admission): array
    {
        return [
            'transfer' => $this->find($transfer),
            'admission' => Admission::details()->findOrFail($admission)->payload(),
        ];
    }

    private function lock(int $transfer): object
    {
        $record = DB::table('admission_transfers')->where('id', $transfer)->lockForUpdate()->first();
        abort_if($record === null, 404, 'Transfer not found.');

        return $record;
    }

    private function find(int $transfer): array
    {
        return $this->payload($this->query()->where('transfers.id', $transfer)->first());
    }

    private function rows(Builder $query): Collection
    {
        return $query->get()->map(fn (object $row) => $this->payload($row));
    }

    private function query(): Builder
    {
        return DB::table('admission_transfers as transfers')
            ->join('admissions', 'admissions.id', '=', 'transfers.admission_id')
            ->join('patients', 'patients.id', '=', 'admissions.patient_id')
            ->join('wards as from_ward', 'from_ward.id', '=', 'transfers.from_ward_id')
            ->join('wards as to_ward', 'to_ward.id', '=', 'transfers.to_ward_id')
            ->join('users as requester', 'requester.id', '=', 'transfers.requested_by')
            ->leftJoin('users as completer', 'completer.id', '=', 'transfers.completed_by')
            ->leftJoin('users as canceller', 'canceller.id', '=', 'transfers.cancelled_by')
            ->select(
                'transfers.id', 'transfers.status', 'transfers.admission_id', 'admissions.admission_number',
                'patients.name as patient_name', 'patients.patient_number',
                'transfers.from_ward_id', 'from_ward.name as from_ward_name', 'transfers.from_bed',
                'transfers.to_ward_id', 'to_ward.name as to_ward_name', 'transfers.to_bed',
                'transfers.reason', 'transfers.requested_at', 'requester.name as requested_by',
                'transfers.completed_at', 'completer.name as completed_by',
                'transfers.cancelled_at', 'canceller.name as cancelled_by',
            );
    }

    private function payload(object $row): array
    {
        return [
            ...((array) $row),
            'requested_at' => ClinicalTime::iso($row->requested_at),
            'completed_at' => ClinicalTime::iso($row->completed_at),
            'cancelled_at' => ClinicalTime::iso($row->cancelled_at),
        ];
    }
}
