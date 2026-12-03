<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pharmacy ordering as the manual shows it: each drug item's dosage form, strength and usual route,
 * the stock of each item per store (the Trade list), and the route chosen on each drug order line.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalog_items', function (Blueprint $table): void {
            $table->string('dosage_form', 40)->nullable();
            $table->string('strength', 60)->nullable();
            $table->string('default_route', 40)->nullable();
        });

        // Stock on hand per store, shown beside each item in the Trade list. IP/Wards only reads it.
        Schema::create('catalog_item_stocks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('catalog_item_id')->constrained()->restrictOnDelete();
            $table->string('store', 100);
            $table->decimal('quantity', 12, 2)->default(0);
            $table->unique(['catalog_item_id', 'store']);
        });

        Schema::table('order_items', function (Blueprint $table): void {
            $table->string('route', 40)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table): void {
            $table->dropColumn('route');
        });

        Schema::dropIfExists('catalog_item_stocks');

        Schema::table('catalog_items', function (Blueprint $table): void {
            $table->dropColumn(['dosage_form', 'strength', 'default_route']);
        });
    }
};
