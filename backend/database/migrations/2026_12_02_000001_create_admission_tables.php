<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patients', function (Blueprint $table): void {
            $table->id();
            $table->string('patient_number', 40)->unique();
            $table->string('name', 160);
        });

        Schema::create('admissions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('patient_id')->constrained()->restrictOnDelete();
            $table->foreignId('ward_id')->constrained()->restrictOnDelete();
            $table->string('admission_number', 40)->unique();
            $table->string('bed', 40)->nullable();
            $table->timestampTz('admitted_at');
            $table->enum('status', ['ready_for_admission', 'under_ip_care'])->default('ready_for_admission');
            $table->timestampsTz();
            $table->index(['ward_id', 'status']);
        });

        Schema::create('admission_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('admission_id')->constrained()->restrictOnDelete();
            $table->string('event', 40);
            $table->foreignId('staff_id')->constrained('users')->restrictOnDelete();
            $table->timestampTz('occurred_at');
            $table->unique(['admission_id', 'event']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admission_events');
        Schema::dropIfExists('admissions');
        Schema::dropIfExists('patients');
    }
};
