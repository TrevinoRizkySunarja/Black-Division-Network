<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nine worlds: a department has its own colour and says whether it is for sale, an agent has a role in its team,
 * and what is no longer in the catalogue is archived instead of deleted. blackdivision:sync-company fills it all.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('departments', function (Blueprint $table) {
            $table->string('accent', 7)->nullable();
            $table->boolean('for_sale')->default(false);
            $table->timestamp('archived_at')->nullable()->index();
        });

        Schema::table('agents', function (Blueprint $table) {
            $table->string('role', 20)->default('specialist');
            $table->timestamp('archived_at')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('agents', function (Blueprint $table) {
            $table->dropIndex(['archived_at']);
            $table->dropColumn(['role', 'archived_at']);
        });

        Schema::table('departments', function (Blueprint $table) {
            $table->dropIndex(['archived_at']);
            $table->dropColumn(['accent', 'for_sale', 'archived_at']);
        });
    }
};
