<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * What a person may do inside one department: view, edit or lead (App\Services\Departments\Access decides). Owners and
 * directors lead everywhere and have no rows. `department` holds the key, like team_runs, so this also works when the
 * register is filled after the migration.
 */
return new class extends Migration
{
    private const DEPARTMENTS = ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'];

    private const LEVELS = ['manager' => 'lead', 'viewer' => 'view'];

    public function up(): void
    {
        Schema::create('department_access', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('department', 40);
            $table->string('level', 10);
            $table->timestamps();
            $table->unique(['user_id', 'department']);
        });

        // Until now everybody could open everything, so nobody loses anything today.
        foreach (DB::table('users')->whereIn('role', array_keys(self::LEVELS))->orderBy('id')->get(['id', 'role']) as $user) {
            DB::table('department_access')->insert(array_map(fn (string $department) => [
                'user_id' => $user->id, 'department' => $department, 'level' => self::LEVELS[$user->role],
                'created_at' => now(), 'updated_at' => now(),
            ], self::DEPARTMENTS));
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('department_access');
    }
};
