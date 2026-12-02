<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $types = ['diagnostic', 'drug', 'supply'];

        Schema::create('catalog_items', function (Blueprint $table) use ($types): void {
            $table->id();
            $table->enum('type', $types);
            $table->string('code', 40)->unique();
            $table->string('name', 160);
            $table->string('unit', 40);
            $table->boolean('active')->default(true);
            $table->index(['type', 'active']);
        });

        Schema::create('orders', function (Blueprint $table) use ($types): void {
            $table->id();
            $table->foreignId('admission_id')->constrained()->restrictOnDelete();
            $table->enum('type', $types);
            $table->string('request_key', 100);
            $table->char('request_fingerprint', 64);
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestampTz('created_at');
            $table->unique(['admission_id', 'request_key']);
        });

        Schema::create('order_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('catalog_item_id')->constrained()->restrictOnDelete();
            $table->string('name', 160);
            $table->string('code', 40);
            $table->string('unit', 40);
            $table->unsignedInteger('quantity');
            $table->string('frequency', 100)->nullable();
            $table->string('instructions', 500)->nullable();
            $table->unique(['order_id', 'catalog_item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('catalog_items');
    }
};
