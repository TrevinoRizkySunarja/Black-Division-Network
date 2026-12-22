<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The paper trading account: fake money only. One row in this module. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paper_accounts', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('currency', 3)->default('EUR');
            $table->decimal('starting_equity', 14, 2);
            $table->decimal('cash', 14, 2);
            $table->timestamp('halted_until')->nullable();
            // Totals, the trade log and the equity curve count from here; older rows stay for the audit trail.
            $table->timestamp('reset_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paper_accounts');
    }
};
