<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('beds', function (Blueprint $table): void {
            $table->string('spot', 80)->nullable();
            $table->decimal('daily_rate', 10, 2)->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('beds', function (Blueprint $table): void {
            $table->dropColumn(['spot', 'daily_rate']);
        });
    }
};
