<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Save As Draft on the order entry screen: one unsent draft per staff member and admission.
        Schema::create('order_drafts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('admission_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->json('payload');
            $table->timestampTz('updated_at');
            $table->unique(['admission_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_drafts');
    }
};
