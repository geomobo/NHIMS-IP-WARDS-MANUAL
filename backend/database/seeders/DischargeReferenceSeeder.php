<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DischargeReferenceSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException('Synthetic discharge data can only be seeded in local or testing environments.');
        }

        DB::table('physicians')->insertOrIgnore([
            ['code' => 'DEMO-PHYS-01', 'name' => 'Dr. Amelia Cruz'],
            ['code' => 'DEMO-PHYS-02', 'name' => 'Dr. Lucas Mendoza'],
            ['code' => 'DEMO-PHYS-03', 'name' => 'Dr. Teresa Villanueva'],
        ]);
        DB::table('discharge_types')->insertOrIgnore([
            ['code' => 'REGULAR', 'name' => 'Regular Discharge'],
            ['code' => 'TRANSFER', 'name' => 'Transfer to Another Facility'],
            ['code' => 'AGAINST_ADVICE', 'name' => 'Against Medical Advice'],
        ]);
    }
}
