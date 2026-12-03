<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Patient List Sponsor and Bal. Amt columns. Billing owns these values; IP/Wards only shows them.
        Schema::table('admissions', function (Blueprint $table): void {
            $table->string('sponsor', 60)->default('Cash');
            $table->decimal('balance_amount', 12, 2)->default(0);
        });

        // Patient List Nursing Advice column: a doctor's instructions to the ward nurses for one admission.
        Schema::create('nursing_advices', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('admission_id')->constrained()->restrictOnDelete();
            $table->foreignId('physician_id')->constrained()->restrictOnDelete();
            $table->string('advice', 1000);
            $table->string('request_key', 100);
            $table->char('request_fingerprint', 64);
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestampTz('created_at');
            $table->unique(['admission_id', 'request_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nursing_advices');

        Schema::table('admissions', function (Blueprint $table): void {
            $table->dropColumn(['sponsor', 'balance_amount']);
        });
    }
};
