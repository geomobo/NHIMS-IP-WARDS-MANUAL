<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('admission_events', function (Blueprint $table): void {
            $table->string('payment_type', 32)->nullable();
            $table->timestampTz('received_date')->nullable();
            $table->string('billing_type', 32)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('admission_events', function (Blueprint $table): void {
            $table->dropColumn(['payment_type', 'received_date', 'billing_type']);
        });
    }
};
