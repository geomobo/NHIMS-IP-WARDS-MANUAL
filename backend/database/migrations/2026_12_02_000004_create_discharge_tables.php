<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('physicians', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name', 160);
        });

        Schema::create('discharge_types', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
        });

        Schema::create('discharge_records', function (Blueprint $table): void {
            $table->foreignId('admission_id')->primary()->constrained()->restrictOnDelete();
            $table->timestampTz('advised_at');
            $table->foreignId('advised_by')->constrained('users')->restrictOnDelete();
            $table->timestampTz('marked_at')->nullable();
            $table->foreignId('marked_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignId('consulting_doctor_id')->nullable()->constrained('physicians')->restrictOnDelete();
            $table->foreignId('discharge_type_id')->nullable()->constrained()->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('discharge_records');
        Schema::dropIfExists('discharge_types');
        Schema::dropIfExists('physicians');
    }
};
