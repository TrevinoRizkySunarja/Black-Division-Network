<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Pilot (paper only): its one row with settings, state and report, the jobs people start, how often candle patterns
 * came, and who finished which assignment. What the agents send is kept as text: a JSON column may change the order
 * of keys, 1.0 or {}, and the state has to go back exactly as it came.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trading_pilot', function (Blueprint $table) {
            $table->id();
            $table->boolean('running')->default(false);
            $table->unsignedInteger('revision')->default(1); // goes up when a person changes something
            $table->unsignedInteger('updates')->default(0); // goes up with every write, so "0 rows changed" always means "too late"
            $table->json('settings');
            $table->timestamp('settings_at')->nullable(); // positions from before this were opened under other settings
            $table->longText('state')->nullable();
            $table->longText('report')->nullable();
            $table->timestamp('report_at')->nullable();
            $table->json('decisions');
            $table->timestamp('started_at')->nullable();
            $table->timestamps();
        });

        Schema::create('trading_jobs', function (Blueprint $table) {
            $table->id();
            $table->uuid()->unique();
            $table->string('kind', 10)->index();
            $table->string('title', 160);
            $table->json('input');
            $table->string('status', 10)->default('queued')->index();
            $table->double('progress')->default(0);
            $table->longText('result')->nullable();
            $table->text('error')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('heard_at'); // last sign of life
            $table->unsignedInteger('updates')->default(0);
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });

        Schema::create('candle_stats', function (Blueprint $table) {
            $table->id();
            $table->string('pattern', 40);
            $table->string('timeframe', 5);
            $table->timestamp('made_at');
            $table->json('stat');
            $table->unique(['pattern', 'timeframe']);
        });

        Schema::create('trading_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('key', 80);
            $table->timestamp('done_at');
            $table->unique(['user_id', 'key']);
        });
    }

    public function down(): void
    {
        foreach (['trading_assignments', 'candle_stats', 'trading_jobs', 'trading_pilot'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
