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

        // Ward code => [bed prefix, number of beds, pricing tier].
        $criticalUnits = ['ICU', 'CCU', 'STRK', 'BURN', 'NICU', 'PICU', 'SICU', 'SDU'];
        $bedLayout = [
            'MED' => ['M', 12, 'general'],
            'SURG' => ['S', 12, 'general'],
            'PED' => ['P', 12, 'general'],
            'OB' => ['O', 12, 'general'],
            'ICU' => ['I', 12, 'critical'],
            'PVT' => ['V', 12, 'private'],
        ];
        foreach (DatabaseSeeder::SERVICE_CENTERS as $code => [, $beds]) {
            $tier = $code === 'ISO' ? 'isolation' : (in_array($code, $criticalUnits, true) ? 'critical' : 'general');
            $bedLayout[$code] = [$code, max($beds, 12), $tier];
        }
        $spotTiers = [
            'general' => [
                ['General Bay', 1200.00],
                ['Middle Bay', 1350.00],
                ['Window Side', 1600.00],
                ['Near Nurse Station', 1750.00],
                ['Corner / Quiet Spot', 1950.00],
                ['Semi-Private Cubicle', 2800.00],
            ],
            'critical' => [
                ['Central Monitoring Bay', 6500.00],
                ['Near Nurse Station', 7200.00],
                ['Window ICU Bay', 7800.00],
                ['Ventilator-Ready Bay', 8500.00],
                ['Corner Isolation Bay', 9500.00],
                ['Private ICU Suite', 11500.00],
            ],
            'private' => [
                ['Standard Private', 3500.00],
                ['Window Private', 4200.00],
                ['Corner Deluxe Room', 5000.00],
                ['Deluxe Near Elevator', 5500.00],
                ['Junior Suite', 7200.00],
                ['Executive Suite', 9800.00],
            ],
            'isolation' => [
                ['Standard Isolation', 3200.00],
                ['Standard Isolation', 3200.00],
                ['Negative-Pressure Room', 4800.00],
                ['Negative-Pressure Room', 4800.00],
                ['Private Isolation Suite', 6200.00],
                ['Private Isolation Suite', 6200.00],
            ],
        ];
        foreach ($bedLayout as $wardCode => [$prefix, $count, $tier]) {
            $ward = DB::table('wards')->where('code', $wardCode)->value('id');
            if ($ward !== null) {
                $spots = $spotTiers[$tier];
                foreach (range(1, $count) as $number) {
                    $code = sprintf('%s-%02d', $prefix, $number);
                    [$spot, $rate] = $spots[intdiv($number - 1, 2) % count($spots)];
                    DB::table('beds')->updateOrInsert(
                        ['ward_id' => $ward, 'code' => $code],
                        ['spot' => $spot, 'daily_rate' => $rate],
                    );
                }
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
            ['AR-SEED-07', 'ADM-260007', 'WARD003', 'DEMO-PHYS-01', 'ER-GENERAL', 'Dengue fever with warning signs'],
            ['AR-SEED-08', 'ADM-260008', 'WARD003', 'DEMO-PHYS-02', 'ER-GENERAL', 'Acute bronchiolitis'],
            ['AR-SEED-09', 'ADM-260009', 'WARD004', 'DEMO-PHYS-03', 'ER-GENERAL', 'Preterm labor at 34 weeks'],
            ['AR-SEED-10', 'ADM-260010', 'WARD004', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED', 'Scheduled cesarean section'],
            ['AR-SEED-11', 'ADM-260011', 'WARD005', 'DEMO-PHYS-01', 'ER-GENERAL', 'Acute myocardial infarction'],
            ['AR-SEED-12', 'ADM-260012', 'WARD005', 'DEMO-PHYS-02', 'ER-GENERAL', 'Septic shock from pneumonia'],
            ['AR-SEED-13', 'ADM-260013', 'WARD006', 'DEMO-PHYS-01', 'DIRECT-WALKIN', 'Chest pain for cardiac workup'],
            ['AR-SEED-14', 'ADM-260014', 'WARD006', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED', 'Elective total knee replacement'],
            ['AR-SEED-15', 'ADM-260015', 'WARD001', 'DEMO-PHYS-01', 'ER-GENERAL', 'Community-acquired pneumonia'],
            ['AR-SEED-16', 'ADM-260016', 'WARD001', 'DEMO-PHYS-02', 'ER-GENERAL', 'Acute bronchial asthma exacerbation'],
            ['AR-SEED-17', 'ADM-260017', 'WARD002', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED', 'Acute cholecystitis for surgery'],
            ['AR-SEED-18', 'ADM-260018', 'WARD002', 'DEMO-PHYS-01', 'ER-GENERAL', 'Incarcerated umbilical hernia'],
            ['AR-SEED-19', 'ADM-260019', 'WARD003', 'DEMO-PHYS-02', 'ER-GENERAL', 'Acute viral gastroenteritis'],
            ['AR-SEED-20', 'ADM-260020', 'WARD004', 'DEMO-PHYS-03', 'DIRECT-WALKIN', 'Preeclampsia without severe features'],
            ['AR-SEED-21', 'ADM-260021', 'WARD005', 'DEMO-PHYS-01', 'ER-GENERAL', 'Acute decompensated heart failure'],
            ['AR-SEED-22', 'ADM-260022', 'WARD006', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED', 'Elective laparoscopic myomectomy'],
            ['AR-SEED-23', 'ADM-260023', 'WARD001', 'DEMO-PHYS-02', 'ER-GENERAL', 'Unstable angina for cardiac monitoring'],
            ['AR-SEED-24', 'ADM-260024', 'WARD002', 'DEMO-PHYS-03', 'ER-GENERAL', 'Closed fracture of right femur'],
        ];
        foreach ($admitted as $request) {
            $this->admittedRequest(...$request);
        }

        // Nursing advice for the admissions already under IP care, shown from the Patient List.
        $advice = [
            ['ADM-260002', 'WARD001', 'DEMO-PHYS-02',
                'Check capillary blood glucose before meals and at bedtime. Notify the doctor of a reading below 70 or above 300.'],
            ['ADM-260004', 'WARD001', 'DEMO-PHYS-01',
                'Monitor blood pressure every hour. Notify the doctor if the systolic pressure is above 180 mmHg.'],
            ['ADM-260006', 'WARD002', 'DEMO-PHYS-02',
                'Keep the patient nothing by mouth after midnight before surgery. Record intake and output every shift.'],
        ];
        foreach ($advice as $entry) {
            $this->nursingAdvice(...$entry);
        }

        $this->bannerDetails();
    }

    /**
     * The details in the patient banner of the order entry screen: registration details of every demo patient,
     * and the admitting doctor, condition, weight, category, classification and waiver of each demo admission.
     */
    private function bannerDetails(): void
    {
        $patients = [
            'PT-260001' => ['Female', '1994-03-14', '0917-000-0001', 'Roman Catholic', 'Teacher'],
            'PT-260002' => ['Male', '1971-08-02', '0917-000-0002', 'Christian', 'Civil Engineer'],
            'PT-260003' => ['Female', '1958-11-23', '0917-000-0003', 'Roman Catholic', 'Retired'],
            'PT-260004' => ['Male', '1989-05-30', '0917-000-0004', 'Iglesia ni Cristo', 'Driver'],
            'PT-260005' => ['Female', '2001-01-09', '0917-000-0005', 'Roman Catholic', 'Student'],
            'PT-260006' => ['Male', '1966-09-17', '0917-000-0006', 'Islam', 'Farmer'],
            'PT-260101' => ['Female', '1979-04-21', '0917-000-0101', 'Roman Catholic', 'Vendor'],
            'PT-260102' => ['Male', '1998-12-05', '0917-000-0102', 'Christian', 'Call Center Agent'],
            'PT-260103' => ['Female', '1962-07-11', '0917-000-0103', 'Roman Catholic', 'Housekeeper'],
            'PT-260104' => ['Male', '1985-02-27', '0917-000-0104', 'Roman Catholic', 'Mechanic'],
            'PT-260105' => ['Female', '1990-10-03', '0917-000-0105', 'Christian', 'Nurse'],
            'PT-260106' => ['Male', '1955-06-19', '0917-000-0106', 'Roman Catholic', 'Retired'],
            'PT-260015' => ['Male', '1984-07-12', '0917-000-0015', 'Roman Catholic', 'Technician'],
            'PT-260016' => ['Female', '1992-11-04', '0917-000-0016', 'Christian', 'Accountant'],
            'PT-260017' => ['Male', '1976-04-28', '0917-000-0017', 'Roman Catholic', 'Business Owner'],
            'PT-260018' => ['Female', '1988-09-19', '0917-000-0018', 'Roman Catholic', 'Pharmacist'],
            'PT-260019' => ['Male', '2018-02-14', '0917-000-0019', 'Christian', 'Student'],
            'PT-260020' => ['Female', '1996-06-22', '0917-000-0020', 'Roman Catholic', 'Teacher'],
            'PT-260021' => ['Male', '1960-12-08', '0917-000-0021', 'Roman Catholic', 'Retired'],
            'PT-260022' => ['Female', '1987-03-30', '0917-000-0022', 'Christian', 'Architect'],
            'PT-260023' => ['Male', '1965-10-15', '0917-000-0023', 'Roman Catholic', 'Driver'],
            'PT-260024' => ['Female', '1972-05-09', '0917-000-0024', 'Iglesia ni Cristo', 'Vendor'],
        ];
        foreach ($patients as $number => [$sex, $birthDate, $phone, $religion, $occupation]) {
            DB::table('patients')->where('patient_number', $number)->whereNull('birth_date')->update([
                'sex' => $sex, 'birth_date' => $birthDate, 'phone' => $phone, 'religion' => $religion, 'occupation' => $occupation,
            ]);
        }

        $admissions = [
            'ADM-260001' => ['DEMO-PHYS-02', 'Stable', '54.50', null, 'SERVICE', false],
            'ADM-260002' => ['DEMO-PHYS-02', 'Stable', '78.00', null, 'PAY', false],
            'ADM-260003' => ['DEMO-PHYS-01', 'Guarded', '61.20', 'Senior Citizen', 'SERVICE', true],
            'ADM-260004' => ['DEMO-PHYS-03', 'Guarded', '82.40', null, 'PAY', false],
            'ADM-260005' => ['DEMO-PHYS-01', 'Surgery Pending', '50.00', null, 'SERVICE', false],
            'ADM-260006' => ['DEMO-PHYS-03', 'Surgery Pending', null, 'Senior Citizen', 'PAY', false],
        ];
        foreach ($admissions as $number => [$doctorCode, $condition, $weight, $category, $classification, $waiver]) {
            DB::table('admissions')->where('admission_number', $number)->whereNull('patient_classification')->update([
                'admitting_doctor_id' => DB::table('physicians')->where('code', $doctorCode)->value('id'),
                'patient_condition' => $condition,
                'weight_kg' => $weight,
                'patient_category' => $category,
                'patient_classification' => $classification,
                'waiver_flag' => $waiver,
            ]);
        }

        // Remarks written on the admission request, opened from "Remarks" in the patient banner.
        $remarks = [
            'AR-SEED-02' => 'Diabetic diet. The patient brought a personal glucometer.',
            'AR-SEED-05' => 'For appendectomy once cleared by anesthesia.',
        ];
        foreach ($remarks as $number => $text) {
            DB::table('admission_requests')->where('request_number', $number)->whereNull('remarks')->update(['remarks' => $text]);
        }
    }

    private function nursingAdvice(string $admissionNumber, string $employeeId, string $physicianCode, string $advice): void
    {
        $admission = DB::table('admissions')->where('admission_number', $admissionNumber)->first(['id', 'admitted_at']);
        $staff = DB::table('users')->where('employee_id', $employeeId)->value('id');
        $physician = DB::table('physicians')->where('code', $physicianCode)->value('id');
        if ($admission === null || $staff === null || $physician === null) {
            return;
        }

        // Same fields and fingerprint as a nursing advice saved from the Patient List.
        $details = ['physician_id' => (int) $physician, 'advice' => $advice];
        DB::table('nursing_advices')->insertOrIgnore($details + [
            'admission_id' => $admission->id,
            'request_key' => 'seed-'.strtolower($admissionNumber),
            'request_fingerprint' => hash('sha256', json_encode($details, JSON_THROW_ON_ERROR)),
            'created_by' => $staff,
            'created_at' => Carbon::parse($admission->admitted_at)->addMinutes(40),
        ]);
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
