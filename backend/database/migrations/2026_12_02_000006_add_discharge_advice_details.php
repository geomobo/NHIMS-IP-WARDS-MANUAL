<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->foreignId('advice_consultant_id')->nullable()->constrained('physicians')->restrictOnDelete();
            $table->text('observation')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('advice_consultant_id');
            $table->dropColumn('observation');
        });
    }
};
