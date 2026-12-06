<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Computerized Physician Order Entry: the ordering doctor and remarks for the whole order.
        Schema::table('orders', function (Blueprint $table): void {
            $table->foreignId('consulting_doctor_id')->nullable()->constrained('physicians')->restrictOnDelete();
            $table->string('remarks', 500)->nullable();
        });

        // Pharmacy grid fields, and the store and effective date of medical supplies.
        Schema::table('order_items', function (Blueprint $table): void {
            $table->string('dose', 100)->nullable();
            $table->decimal('intake_quantity', 8, 2)->nullable();
            $table->timestampTz('start_at')->nullable();
            $table->unsignedSmallInteger('days')->nullable();
            $table->string('priority', 20)->nullable();
            $table->string('store', 100)->nullable();
            $table->string('remarks', 500)->nullable();
            $table->boolean('discharge_medication')->default(false);
        });

        // Mark for Discharge: expected discharge date and the PhilHealth fields confirmation.
        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->timestampTz('expected_discharge_date')->nullable();
            $table->boolean('philhealth_confirmed')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->dropColumn(['expected_discharge_date', 'philhealth_confirmed']);
        });

        Schema::table('order_items', function (Blueprint $table): void {
            $table->dropColumn([
                'dose', 'intake_quantity', 'start_at', 'days', 'priority', 'store', 'remarks', 'discharge_medication',
            ]);
        });

        Schema::table('orders', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('consulting_doctor_id');
            $table->dropColumn('remarks');
        });
    }
};
