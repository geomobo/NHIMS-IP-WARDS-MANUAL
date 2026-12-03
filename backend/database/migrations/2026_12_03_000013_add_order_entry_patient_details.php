<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The details in the patient banner of the order entry screen (Computerized Physician Order Entry),
 * and the item name shown beside the generic name of a drug.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Registration details, shown as Sex, Age, Phone, Religion and Occupation.
        Schema::table('patients', function (Blueprint $table): void {
            $table->string('sex', 10)->nullable();
            $table->date('birth_date')->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('religion', 60)->nullable();
            $table->string('occupation', 100)->nullable();
        });

        Schema::table('admissions', function (Blueprint $table): void {
            $table->foreignId('admitting_doctor_id')->nullable()->constrained('physicians')->restrictOnDelete();
            $table->string('patient_condition', 100)->nullable();
            $table->decimal('weight_kg', 5, 2)->nullable();
            $table->string('patient_category', 60)->nullable();
            // PAY or SERVICE.
            $table->string('patient_classification', 20)->nullable();
            $table->boolean('waiver_flag')->default(false);
        });

        // Pharmacy "Item Name": the stocked product for a generic drug, such as Paracetamol 500 mg Tablet.
        Schema::table('catalog_items', function (Blueprint $table): void {
            $table->string('item_name', 160)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('catalog_items', function (Blueprint $table): void {
            $table->dropColumn('item_name');
        });

        Schema::table('admissions', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('admitting_doctor_id');
            $table->dropColumn(['patient_condition', 'weight_kg', 'patient_category', 'patient_classification', 'waiver_flag']);
        });

        Schema::table('patients', function (Blueprint $table): void {
            $table->dropColumn(['sex', 'birth_date', 'phone', 'religion', 'occupation']);
        });
    }
};
