<?php

namespace Database\Seeders;

use App\Models\Admission;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException('Synthetic ward data can only be seeded in local or testing environments.');
        }

        DB::transaction(function (): void {
            $medicalWard = $this->ward('MED', 'Medical Ward');
            $surgicalWard = $this->ward('SURG', 'Surgical Ward');
            $medicalStaff = $this->staff('WARD001', 'Ana Reyes', $medicalWard);
            $surgicalStaff = $this->staff('WARD002', 'Paolo Cruz', $surgicalWard);

            $this->admission('001', 'Isabel Santos', $medicalWard, 'M-01', '2026-12-02T01:20:00Z');
            $this->admission('002', 'Gabriel Lim', $medicalWard, 'M-02', '2026-12-02T00:45:00Z', $medicalStaff);
            $this->admission('003', 'Elena Bautista', $medicalWard, 'M-03', '2026-12-02T00:10:00Z');
            $this->admission('004', 'Miguel Flores', $medicalWard, 'M-04', '2026-12-01T23:40:00Z', $medicalStaff);
            $this->admission('005', 'Lucia Mendoza', $surgicalWard, 'S-01', '2026-12-02T01:10:00Z');
            $this->admission('006', 'Rafael Aquino', $surgicalWard, 'S-02', '2026-12-02T00:25:00Z', $surgicalStaff);

            $this->catalog();
            $this->call(DischargeReferenceSeeder::class);
            $this->call(InpatientModuleSeeder::class);
        });
    }

    private function ward(string $code, string $name): int
    {
        DB::table('wards')->insertOrIgnore(['code' => $code, 'name' => $name]);

        return DB::table('wards')->where('code', $code)->value('id');
    }

    private function staff(string $employeeId, string $name, int $ward): User
    {
        $user = User::firstOrCreate(['employee_id' => $employeeId], [
            'name' => $name,
            'password' => 'ward-demo-2026',
        ]);
        $user->wards()->syncWithoutDetaching([$ward]);

        return $user;
    }

    private function admission(string $suffix, string $name, int $ward, string $bed, string $date, ?User $receiver = null): void
    {
        $patientNumber = 'PT-260'.$suffix;
        DB::table('patients')->insertOrIgnore(['patient_number' => $patientNumber, 'name' => $name]);
        $patient = DB::table('patients')->where('patient_number', $patientNumber)->value('id');
        $admissionNumber = 'ADM-260'.$suffix;
        $admittedAt = Carbon::parse($date);
        $created = DB::table('admissions')->insertOrIgnore([
            'admission_number' => $admissionNumber,
            'patient_id' => $patient,
            'ward_id' => $ward,
            'bed' => $bed,
            'status' => $receiver ? Admission::UNDER_CARE : Admission::READY,
            'admitted_at' => $admittedAt,
            'created_at' => $admittedAt,
            'updated_at' => $receiver ? $admittedAt->copy()->addMinutes(20) : $admittedAt,
        ]);

        if ($created && $receiver) {
            DB::table('admission_events')->insert([
                'admission_id' => DB::table('admissions')->where('admission_number', $admissionNumber)->value('id'),
                'event' => 'received',
                'staff_id' => $receiver->id,
                'occurred_at' => $admittedAt->copy()->addMinutes(20),
            ]);
        }
    }

    private function catalog(): void
    {
        $services = [
            ['LAB-CBC', 'Complete Blood Count', 'test', 'Laboratory', 'Clinical Laboratory'],
            ['LAB-URINE', 'Urinalysis', 'test', 'Laboratory', 'Clinical Laboratory'],
            ['LAB-GLUCOSE', 'Blood Glucose', 'test', 'Laboratory', 'Clinical Laboratory'],
            ['RAD-CXR', 'Chest X-ray', 'exam', 'Radiology', 'X-ray'],
            ['RAD-ABD-XR', 'Abdominal X-ray', 'exam', 'Radiology', 'X-ray'],
            ['US-ABD', 'Abdominal Ultrasound', 'exam', 'Radiology', 'Ultrasound'],
            ['US-PELVIS', 'Pelvic Ultrasound', 'exam', 'Radiology', 'Ultrasound'],
            ['CT-HEAD', 'Head CT Scan', 'exam', 'Radiology', 'CT Scan'],
        ];

        foreach ($services as [$code, $name, $unit, $department, $serviceCenter]) {
            DB::table('catalog_items')->upsert([
                compact('code', 'name', 'unit', 'department') + [
                    'type' => 'diagnostic', 'service_center' => $serviceCenter,
                ],
            ], ['code'], ['department', 'service_center']);
        }

        $items = [
            ['RX-PARA', 'drug', 'Paracetamol', 'tablet'],
            ['RX-CET', 'drug', 'Cetirizine', 'tablet'],
            ['RX-ORS', 'drug', 'Oral Rehydration Salts', 'sachet'],
            ['RX-LORA', 'drug', 'Loratadine', 'tablet'],
            ['SUP-GZ', 'supply', 'Sterile Gauze', 'pack'],
            ['SUP-GL', 'supply', 'Examination Gloves', 'pair'],
            ['SUP-TAPE', 'supply', 'Medical Tape', 'roll'],
            ['SUP-ALC', 'supply', 'Alcohol Swabs', 'pack'],
        ];

        foreach ($items as [$code, $type, $name, $unit]) {
            DB::table('catalog_items')->insertOrIgnore(compact('code', 'type', 'name', 'unit'));
        }
    }
}
