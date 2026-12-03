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
            $this->admission('002', 'Gabriel Lim', $medicalWard, 'M-02', '2026-12-02T00:45:00Z', $medicalStaff,
                sponsor: 'PhilHealth', balance: '1250.00');
            $this->admission('003', 'Elena Bautista', $medicalWard, 'M-03', '2026-12-02T00:10:00Z');
            $this->admission('004', 'Miguel Flores', $medicalWard, 'M-04', '2026-12-01T23:40:00Z', $medicalStaff,
                balance: '3480.50');
            $this->admission('005', 'Lucia Mendoza', $surgicalWard, 'S-01', '2026-12-02T01:10:00Z', sponsor: 'PhilHealth');
            $this->admission('006', 'Rafael Aquino', $surgicalWard, 'S-02', '2026-12-02T00:25:00Z', $surgicalStaff,
                sponsor: 'HMO', balance: '860.00');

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

    private function admission(
        string $suffix,
        string $name,
        int $ward,
        string $bed,
        string $date,
        ?User $receiver = null,
        string $sponsor = 'Cash',
        string $balance = '0.00',
    ): void {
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
            'sponsor' => $sponsor,
            'balance_amount' => $balance,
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

        // Drugs carry the generic name and the stocked item (Pharmacy "Generic Name" and "Item Name"), the item's
        // dosage form, strength and usual route, and its stock in IP Pharmacy, Pharmacy Satellite and Central Supply.
        $drugs = [
            ['RX-PARA', 'Paracetamol', 'Paracetamol 500 mg Tablet', 'tablet', 'Tablet', '500 mg', 'Oral', [4941, 1200, 14996]],
            ['RX-PARA-SYR', 'Paracetamol', 'Paracetamol 250 mg/5 mL Syrup, 60 mL', 'bottle', 'Syrup', '250 mg/5 mL', 'Oral', [85, 20, 300]],
            ['RX-PARA-AMP', 'Paracetamol', 'Paracetamol 150 mg/mL, 2 mL Ampule', 'ampule', 'Ampule', '150 mg/mL', 'IV', [240, 0, 1500]],
            ['RX-CET', 'Cetirizine', 'Cetirizine 10 mg Tablet', 'tablet', 'Tablet', '10 mg', 'Oral', [600, 150, 2000]],
            ['RX-ORS', 'Oral Rehydration Salts', 'Oral Rehydration Salts 20.5 g Sachet', 'sachet', 'Sachet', '20.5 g', 'Oral', [310, 0, 900]],
            ['RX-LORA', 'Loratadine', 'Loratadine 10 mg Tablet', 'tablet', 'Tablet', '10 mg', 'Oral', [420, 80, 1500]],
            ['RX-CEFTRI', 'Ceftriaxone', 'Ceftriaxone 1 g Vial', 'vial', 'Vial', '1 g', 'IV', [180, 40, 1000]],
            ['RX-OMEP-CAP', 'Omeprazole', 'Omeprazole 20 mg Capsule', 'capsule', 'Capsule', '20 mg', 'Oral', [900, 200, 3000]],
            ['RX-OMEP-VIAL', 'Omeprazole', 'Omeprazole 40 mg Vial', 'vial', 'Vial', '40 mg', 'IV', [0, 0, 350]],
        ];
        $stores = ['IP Pharmacy', 'Pharmacy Satellite', 'Central Supply'];

        foreach ($drugs as [$code, $name, $itemName, $unit, $form, $strength, $route, $stock]) {
            DB::table('catalog_items')->upsert([[
                'code' => $code, 'type' => 'drug', 'name' => $name, 'item_name' => $itemName, 'unit' => $unit,
                'dosage_form' => $form, 'strength' => $strength, 'default_route' => $route,
            ]], ['code'], ['item_name', 'dosage_form', 'strength', 'default_route']);
            $item = DB::table('catalog_items')->where('code', $code)->value('id');
            DB::table('catalog_item_stocks')->insertOrIgnore(array_map(fn (string $store, int $quantity): array => [
                'catalog_item_id' => $item, 'store' => $store, 'quantity' => $quantity,
            ], $stores, $stock));
        }

        $supplies = [
            ['SUP-GZ', 'Sterile Gauze', 'pack'],
            ['SUP-GL', 'Examination Gloves', 'pair'],
            ['SUP-TAPE', 'Medical Tape', 'roll'],
            ['SUP-ALC', 'Alcohol Swabs', 'pack'],
        ];

        foreach ($supplies as [$code, $name, $unit]) {
            DB::table('catalog_items')->insertOrIgnore(['code' => $code, 'type' => 'supply', 'name' => $name, 'unit' => $unit]);
        }
    }
}
