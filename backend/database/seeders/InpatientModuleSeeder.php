<?php

namespace Database\Seeders;

use App\Models\AdmissionRequest;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class InpatientModuleSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException('Synthetic inpatient data can only be seeded in local or testing environments.');
        }

        DB::table('admission_types')->insertOrIgnore([
            ['code' => 'ER-GENERAL', 'name' => 'Emergency Room - General'],
            ['code' => 'DIRECT-WALKIN', 'name' => 'Direct Admission - Walk-in'],
            ['code' => 'DIRECT-SCHEDULED', 'name' => 'Direct Admission - Scheduled'],
        ]);

        foreach (['MED' => 'M', 'SURG' => 'S'] as $wardCode => $prefix) {
            $ward = DB::table('wards')->where('code', $wardCode)->value('id');
            if ($ward !== null) {
                DB::table('beds')->insertOrIgnore(array_map(fn (int $number) => [
                    'ward_id' => $ward,
                    'code' => sprintf('%s-%02d', $prefix, $number),
                ], range(1, 8)));
            }
        }

        // Registered patients without an admission, available for new admission requests.
        DB::table('patients')->insertOrIgnore([
            ['patient_number' => 'PT-260101', 'name' => 'Carmen Villareal'],
            ['patient_number' => 'PT-260102', 'name' => 'Diego Ramos'],
            ['patient_number' => 'PT-260103', 'name' => 'Rosa Navarro'],
            ['patient_number' => 'PT-260104', 'name' => 'Antonio Garcia'],
            ['patient_number' => 'PT-260105', 'name' => 'Teresa Domingo'],
            ['patient_number' => 'PT-260106', 'name' => 'Jose Pascual'],
        ]);

        $this->pendingRequest('AR-DEMO-01', 'PT-260101', 'MED', 'WARD001', 'DEMO-PHYS-02', 'ER-GENERAL',
            'Community-acquired pneumonia', '2026-12-02T02:05:00Z');
        $this->pendingRequest('AR-DEMO-02', 'PT-260104', 'SURG', 'WARD002', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED',
            'Scheduled laparoscopic cholecystectomy', '2026-12-02T01:40:00Z');

        // The admitted requests behind the seeded admissions give the Patient List its consultant,
        // reason for admission, and admission type.
        $admitted = [
            ['AR-SEED-01', 'ADM-260001', 'WARD001', 'DEMO-PHYS-01', 'ER-GENERAL', 'Acute gastroenteritis with moderate dehydration'],
            ['AR-SEED-02', 'ADM-260002', 'WARD001', 'DEMO-PHYS-02', 'DIRECT-WALKIN', 'Uncontrolled type 2 diabetes mellitus'],
            ['AR-SEED-03', 'ADM-260003', 'WARD001', 'DEMO-PHYS-03', 'ER-GENERAL', 'Urinary tract infection for IV antibiotics'],
            ['AR-SEED-04', 'ADM-260004', 'WARD001', 'DEMO-PHYS-01', 'ER-GENERAL', 'Hypertensive urgency'],
            ['AR-SEED-05', 'ADM-260005', 'WARD002', 'DEMO-PHYS-03', 'ER-GENERAL', 'Acute appendicitis for appendectomy'],
            ['AR-SEED-06', 'ADM-260006', 'WARD002', 'DEMO-PHYS-02', 'DIRECT-SCHEDULED', 'Scheduled inguinal hernia repair'],
        ];
        foreach ($admitted as $request) {
            $this->admittedRequest(...$request);
        }
    }

    private function admittedRequest(
        string $number,
        string $admissionNumber,
        string $employeeId,
        string $physicianCode,
        string $typeCode,
        string $reason,
    ): void {
        $admission = DB::table('admissions')->where('admission_number', $admissionNumber)
            ->first(['id', 'patient_id', 'ward_id', 'admitted_at']);
        $references = [
            'requested_by' => DB::table('users')->where('employee_id', $employeeId)->value('id'),
            'physician_id' => DB::table('physicians')->where('code', $physicianCode)->value('id'),
            'admission_type_id' => DB::table('admission_types')->where('code', $typeCode)->value('id'),
        ];
        if ($admission === null || in_array(null, $references, true)
            || DB::table('admission_requests')->where('admission_id', $admission->id)->exists()) {
            return;
        }

        DB::table('admission_requests')->insertOrIgnore($references + [
            'request_number' => $number,
            'patient_id' => $admission->patient_id,
            'ward_id' => $admission->ward_id,
            'reason' => $reason,
            'status' => AdmissionRequest::ADMITTED,
            'request_key' => 'seed-'.strtolower($number),
            'request_fingerprint' => hash('sha256', $number),
            'requested_at' => Carbon::parse($admission->admitted_at)->subMinutes(30),
            'admission_id' => $admission->id,
        ]);
    }

    private function pendingRequest(
        string $number,
        string $patientNumber,
        string $wardCode,
        string $employeeId,
        string $physicianCode,
        string $typeCode,
        string $reason,
        string $requestedAt,
    ): void {
        $references = [
            'patient_id' => DB::table('patients')->where('patient_number', $patientNumber)->value('id'),
            'ward_id' => DB::table('wards')->where('code', $wardCode)->value('id'),
            'requested_by' => DB::table('users')->where('employee_id', $employeeId)->value('id'),
            'physician_id' => DB::table('physicians')->where('code', $physicianCode)->value('id'),
            'admission_type_id' => DB::table('admission_types')->where('code', $typeCode)->value('id'),
        ];
        if (in_array(null, $references, true)) {
            return;
        }

        DB::table('admission_requests')->insertOrIgnore($references + [
            'request_number' => $number,
            'reason' => $reason,
            'status' => AdmissionRequest::PENDING,
            'request_key' => 'seed-'.strtolower($number),
            'request_fingerprint' => hash('sha256', $number),
            'requested_at' => Carbon::parse($requestedAt),
        ]);
    }
}
