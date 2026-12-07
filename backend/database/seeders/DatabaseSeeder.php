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
    /**
     * The extra demo service centers: ward code => [name, number of beds]. Each bed's code is the ward code and a
     * two-digit number, for example CARD-01.
     */
    public const SERVICE_CENTERS = [
        'CARD' => ['Cardiology Ward', 8],
        'CCU' => ['Coronary Care Unit', 6],
        'NEURO' => ['Neurology Ward', 8],
        'STROKE' => ['Stroke Unit', 6],
        'ORTHO' => ['Orthopedic Ward', 8],
        'ONCO' => ['Oncology Ward', 8],
        'NEPH' => ['Nephrology Ward', 6],
        'PULMO' => ['Pulmonary Ward', 8],
        'GI' => ['Gastroenterology Ward', 6],
        'URO' => ['Urology Ward', 6],
        'ENT' => ['ENT Ward', 6],
        'OPHTHA' => ['Ophthalmology Ward', 6],
        'GERI' => ['Geriatric Ward', 8],
        'PSYCH' => ['Psychiatry Ward', 8],
        'ISO' => ['Isolation Ward', 6],
        'BURN' => ['Burn Unit', 6],
        'NICU' => ['Neonatal Intensive Care Unit', 10],
        'PICU' => ['Pediatric Intensive Care Unit', 6],
        'SICU' => ['Surgical Intensive Care Unit', 6],
        'SDU' => ['Step-Down Unit', 8],
    ];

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

            $pediatricWard = $this->ward('PED', 'Pediatric Ward');
            $obWard = $this->ward('OB', 'OB-Gyne Ward');
            $icuWard = $this->ward('ICU', 'Intensive Care Unit');
            $privateWard = $this->ward('PVT', 'Private Ward');
            $pediatricStaff = $this->staff('WARD003', 'Liza Manalo', $pediatricWard);
            $obStaff = $this->staff('WARD004', 'Grace Villanueva', $obWard);
            $icuStaff = $this->staff('WARD005', 'Mark Dizon', $icuWard);
            $privateStaff = $this->staff('WARD006', 'Joy Ramirez', $privateWard);

            $this->admission('007', 'Sofia Del Rosario', $pediatricWard, 'P-01', '2026-12-02T01:35:00Z');
            $this->admission('008', 'Nathan Castillo', $pediatricWard, 'P-02', '2026-12-01T22:50:00Z', $pediatricStaff,
                sponsor: 'PhilHealth', balance: '540.00');
            $this->admission('009', 'Andrea Gomez', $obWard, 'O-01', '2026-12-02T00:55:00Z');
            $this->admission('010', 'Patricia Lopez', $obWard, 'O-02', '2026-12-01T21:30:00Z', $obStaff,
                sponsor: 'PhilHealth', balance: '2150.00');
            $this->admission('011', 'Roberto Santiago', $icuWard, 'I-01', '2026-12-02T00:05:00Z');
            $this->admission('012', 'Ernesto Valdez', $icuWard, 'I-02', '2026-12-01T20:15:00Z', $icuStaff,
                sponsor: 'HMO', balance: '18420.75');
            $this->admission('013', 'Victoria Chua', $privateWard, 'V-01', '2026-12-02T01:50:00Z', sponsor: 'HMO');
            $this->admission('014', 'Benjamin Tan', $privateWard, 'V-02', '2026-12-01T23:05:00Z', $privateStaff,
                balance: '6900.00');

            foreach (self::SERVICE_CENTERS as $code => [$name]) {
                $this->ward($code, $name);
            }

            $cardiologyWard = DB::table('wards')->where('code', 'CARD')->value('id');
            $orthopedicWard = DB::table('wards')->where('code', 'ORTHO')->value('id');

            // 10 additional pending (Ready for Admission) patients across wards.
            $this->admission('015', 'Marco Villanueva', $medicalWard, 'M-05', '2026-12-07T01:10:00Z');
            $this->admission('016', 'Clarissa Navarro', $medicalWard, 'M-06', '2026-12-07T01:25:00Z', sponsor: 'PhilHealth');
            $this->admission('017', 'Daniel Soriano', $surgicalWard, 'S-03', '2026-12-07T01:40:00Z', sponsor: 'HMO');
            $this->admission('018', 'Beatrice Mercado', $surgicalWard, 'S-04', '2026-12-07T01:55:00Z');
            $this->admission('019', 'Mateo Salazar', $pediatricWard, 'P-03', '2026-12-07T02:10:00Z', sponsor: 'PhilHealth');
            $this->admission('020', 'Camille Enriquez', $obWard, 'O-03', '2026-12-07T02:25:00Z', sponsor: 'PhilHealth');
            $this->admission('021', 'Arturo Pangilinan', $icuWard, 'I-04', '2026-12-07T02:40:00Z', sponsor: 'HMO');
            $this->admission('022', 'Marisol Ocampo', $privateWard, 'V-03', '2026-12-07T02:55:00Z', sponsor: 'HMO');
            $this->admission('023', 'Ramon Tolentino', $cardiologyWard, 'CARD-01', '2026-12-07T03:10:00Z', sponsor: 'PhilHealth');
            $this->admission('024', 'Lourdes Bautista', $orthopedicWard, 'ORTHO-01', '2026-12-07T03:25:00Z');

            // Every demo staff member is assigned every ward, so each one's Ward List shows them all.
            $allWards = DB::table('wards')->pluck('id')->all();
            foreach ([$medicalStaff, $surgicalStaff, $pediatricStaff, $obStaff, $icuStaff, $privateStaff] as $user) {
                $user->wards()->syncWithoutDetaching($allWards);
            }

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
