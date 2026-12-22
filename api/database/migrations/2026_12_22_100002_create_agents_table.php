<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Company register: one row per agent. `key` is "<department>.<slug>"; the slug is what
 * agent_events.agent and actions.proposed_by hold. `status` is checked in code (Agent::STATUSES).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('department_id')->constrained()->cascadeOnDelete();
            $table->string('key', 80)->unique();
            $table->string('name', 80);
            $table->string('job', 160);
            $table->string('trigger', 120);
            $table->json('tools');
            $table->boolean('needs_approval')->default(false);
            $table->string('status', 20);
            $table->boolean('enabled')->default(true);
            $table->boolean('locked')->default(false);
            $table->text('workflow');
            $table->timestamp('workflow_edited_at')->nullable();
            $table->timestamp('last_run_at')->nullable();
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agents');
    }
};
