<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** One point per 5 minutes for the equity curve; blackdivision:prune removes points older than 90 days. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paper_equity_points', function (Blueprint $table) {
            $table->id();
            $table->foreignId('account_id')->constrained('paper_accounts')->cascadeOnDelete();
            $table->dateTime('at'); // not timestamp: MySQL 5.7 and old MariaDB add ON UPDATE to it
            $table->decimal('equity', 14, 2);

            $table->index(['account_id', 'at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paper_equity_points');
    }
};
