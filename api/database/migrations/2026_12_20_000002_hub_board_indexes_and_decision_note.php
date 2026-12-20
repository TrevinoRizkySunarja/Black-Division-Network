<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - decision_note: the owner's own rejection note, kept apart from the agent's reason (it may contain
 *   names or numbers and must not reach the hub board).
 * - indexes for the hub board's 30-second aggregates.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('actions', function (Blueprint $table) {
            $table->string('decision_note', 255)->nullable()->after('reason');
            $table->index(['status', 'created_at']);
        });
        Schema::table('agent_events', function (Blueprint $table) {
            $table->index(['type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('agent_events', function (Blueprint $table) {
            $table->dropIndex(['type', 'created_at']);
        });
        Schema::table('actions', function (Blueprint $table) {
            $table->dropIndex(['status', 'created_at']);
            $table->dropColumn('decision_note');
        });
    }
};
