<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admission_transfers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('admission_id')->constrained()->restrictOnDelete();
            $table->foreignId('from_ward_id')->constrained('wards')->restrictOnDelete();
            $table->string('from_bed', 40)->nullable();
            $table->foreignId('to_ward_id')->constrained('wards')->restrictOnDelete();
            $table->string('to_bed', 40)->nullable();
            $table->string('reason', 500);
            $table->enum('status', ['pending', 'completed', 'cancelled'])->default('pending');
            $table->foreignId('requested_by')->constrained('users')->restrictOnDelete();
            $table->timestampTz('requested_at');
            $table->foreignId('completed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestampTz('completed_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestampTz('cancelled_at')->nullable();
            $table->index(['admission_id', 'status']);
            $table->index(['from_ward_id', 'status']);
            $table->index(['to_ward_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admission_transfers');
    }
};
