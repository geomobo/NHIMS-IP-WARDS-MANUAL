<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admission_types', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name', 120);
        });

        Schema::create('beds', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('ward_id')->constrained()->restrictOnDelete();
            $table->string('code', 40);
            $table->unique(['ward_id', 'code']);
        });

        Schema::create('admission_requests', function (Blueprint $table): void {
            $table->id();
            $table->string('request_number', 40)->unique();
            $table->foreignId('patient_id')->constrained()->restrictOnDelete();
            $table->foreignId('ward_id')->constrained()->restrictOnDelete();
            $table->foreignId('physician_id')->constrained()->restrictOnDelete();
            $table->foreignId('admission_type_id')->constrained()->restrictOnDelete();
            $table->string('reason', 500);
            $table->string('remarks', 1000)->nullable();
            $table->enum('status', ['pending', 'admitted', 'cancelled'])->default('pending');
            $table->string('request_key', 100);
            $table->char('request_fingerprint', 64);
            $table->foreignId('requested_by')->constrained('users')->restrictOnDelete();
            $table->timestampTz('requested_at');
            $table->foreignId('admission_id')->nullable()->unique()->constrained()->restrictOnDelete();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestampTz('cancelled_at')->nullable();
            $table->string('cancel_reason', 500)->nullable();
            $table->unique(['requested_by', 'request_key']);
            $table->index(['ward_id', 'status']);
            $table->index(['patient_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admission_requests');
        Schema::dropIfExists('beds');
        Schema::dropIfExists('admission_types');
    }
};
