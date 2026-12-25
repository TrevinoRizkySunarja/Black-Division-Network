<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The latest set of the strategy lab (paper only). One row per result; the big series are apart, so the list stays light. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lab_results', function (Blueprint $table) {
            $table->id();
            $table->string('key', 120)->unique(); // the lab's own id, e.g. ema_trend:BTC-EUR:1d:long
            $table->timestamp('made_at');
            $table->json('summary');
            $table->json('series');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lab_results');
    }
};
