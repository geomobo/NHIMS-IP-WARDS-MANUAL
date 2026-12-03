<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Models\AdmissionRequest;
use App\Support\Search;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PatientController
{
    /**
     * Find registered patients for an admission request, with what would block a new request.
     */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['search' => ['required', 'string', 'min:2', 'max:100']]);

        $patients = DB::table('patients')->select('patients.id', 'patients.name', 'patients.patient_number')
            ->selectSub(DB::table('admissions')->selectRaw('count(*)')
                ->whereColumn('admissions.patient_id', 'patients.id')
                ->whereIn('admissions.status', Admission::ACTIVE), 'active_admissions')
            ->selectSub(DB::table('admission_requests')->selectRaw('count(*)')
                ->whereColumn('admission_requests.patient_id', 'patients.id')
                ->where('admission_requests.status', AdmissionRequest::PENDING), 'pending_requests');
        Search::apply($patients, $filters['search'], ['patients.name', 'patients.patient_number']);

        return response()->json([
            'patients' => $patients->orderBy('patients.name')->orderBy('patients.id')->limit(20)->get()
                ->map(fn (object $patient) => [
                    'id' => $patient->id,
                    'name' => $patient->name,
                    'patient_number' => $patient->patient_number,
                    'admitted' => (int) $patient->active_admissions > 0,
                    'pending_request' => (int) $patient->pending_requests > 0,
                ]),
        ])->header('Cache-Control', 'no-store');
    }
}
