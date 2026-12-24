<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paper_positions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('account_id')->constrained('paper_accounts')->cascadeOnDelete();
            $table->string('pair', 10);
            $table->string('side', 5);
            $table->string('agent', 50); // the agent slug, e.g. entry
            $table->decimal('size', 18, 8);
            $table->decimal('entry_price', 18, 8);
            $table->decimal('stop_price', 18, 8);
            $table->decimal('target_price', 18, 8)->nullable();
            $table->decimal('exit_price', 18, 8)->nullable();
            $table->decimal('fees', 14, 4)->default(0); // open fee, plus the close fee once closed
            $table->decimal('pnl', 14, 4)->nullable(); // after both fees
            $table->string('status', 6)->default('open');
            $table->string('open_reason', 500);
            $table->string('close_reason', 500)->nullable();
            // dateTime: MySQL 5.7 and old MariaDB add ON UPDATE to the first NOT NULL timestamp.
            $table->dateTime('opened_at');
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();

            $table->index(['account_id', 'status']);
            $table->index(['account_id', 'closed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paper_positions');
    }
};
