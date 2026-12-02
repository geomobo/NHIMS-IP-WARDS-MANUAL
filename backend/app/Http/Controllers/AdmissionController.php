<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdmissionController
{
    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);
        $filters = $request->validate([
            'status' => ['nullable', Rule::in([Admission::READY, Admission::UNDER_CARE])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $admissions = Admission::details()->where('admissions.ward_id', $ward);

        if (! empty($filters['status'])) {
            $admissions->where('admissions.status', $filters['status']);
        }

        if (isset($filters['search']) && $filters['search'] !== '') {
            $search = '%'.strtr(mb_strtolower($filters['search']), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $admissions->where(function (Builder $query) use ($search): void {
                $query->whereRaw("LOWER(patients.name) LIKE ? ESCAPE '!'", [$search])
                    ->orWhereRaw("LOWER(patients.patient_number) LIKE ? ESCAPE '!'", [$search])
                    ->orWhereRaw("LOWER(admissions.admission_number) LIKE ? ESCAPE '!'", [$search])
                    ->orWhereRaw("LOWER(admissions.bed) LIKE ? ESCAPE '!'", [$search]);
            });
        }

        return response()->json([
            'admissions' => $admissions->orderByDesc('admissions.admitted_at')->orderBy('admissions.id')
                ->get()->map(fn (Admission $admission) => $admission->payload()),
        ])->header('Cache-Control', 'no-store');
    }

    public function receive(Request $request, int $admission): JsonResponse
    {
        $user = $request->user();

        $received = DB::transaction(function () use ($user, $admission) {
            $record = Admission::query()->lockForUpdate()->findOrFail($admission);
            $user->authorizeWard($record->ward_id);

            abort_unless($record->status === Admission::READY, 409, 'This admission has already been received.');

            $record->status = Admission::UNDER_CARE;
            $record->save();

            DB::table('admission_events')->insert([
                'admission_id' => $record->id,
                'event' => 'received',
                'staff_id' => $user->id,
                'occurred_at' => now(),
            ]);

            return Admission::details()->findOrFail($record->id)->payload();
        }, attempts: 3);

        return response()->json(['admission' => $received])->header('Cache-Control', 'no-store');
    }
}
