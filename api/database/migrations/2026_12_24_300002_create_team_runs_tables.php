<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** An assignment that goes round a team of five, and what each of them wrote. Statuses are checked in code. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('team_runs', function (Blueprint $table) {
            $table->id();
            $table->uuid()->unique();
            $table->string('department', 40)->index(); // the key: a run outlives an archived department
            $table->string('title', 160);
            $table->text('brief');
            $table->string('status', 20)->default('queued')->index();
            $table->longText('result')->nullable();
            $table->text('error')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->timestamp('heard_at'); // last sign of life, for the 15-minute limit
            $table->unsignedInteger('updates')->default(0); // goes up with every write, so "0 rows changed" always means "too late"
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });

        Schema::create('team_steps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('team_run_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('position');
            $table->string('role', 20);
            $table->string('agent', 50);
            $table->string('status', 20)->default('waiting');
            $table->longText('output')->nullable();
            $table->string('verdict', 20)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->unique(['team_run_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('team_steps');
        Schema::dropIfExists('team_runs');
    }
};
