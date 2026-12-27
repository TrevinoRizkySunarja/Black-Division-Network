<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Puts the agent trading.pilot in a register that is already filled, so the Pilot works right after the migration. In an
 * empty one blackdivision:sync-company does it, from the same file. Rolling back archives the agent: its workflow
 * can hold somebody's own text.
 */
return new class extends Migration
{
    public function up(): void
    {
        $department = DB::table('departments')->where('key', 'trading')->first();
        if ($department === null) {
            return;
        }
        if (DB::table('agents')->where('key', 'trading.pilot')->exists()) {
            DB::table('agents')->where('key', 'trading.pilot')->update(['archived_at' => null]);

            return;
        }

        $agents = (require database_path('seeders/data/company/trading.php'))['agents'];
        $sort = array_search('pilot', array_column($agents, 'slug'), true);
        $pilot = $agents[$sort];
        DB::table('agents')->insert([
            'department_id' => $department->id, 'key' => 'trading.pilot', 'role' => $pilot['role'], 'name' => $pilot['name'], 'job' => $pilot['job'],
            'trigger' => $pilot['trigger'], 'tools' => json_encode($pilot['tools']), 'needs_approval' => $pilot['needs_approval'], 'status' => $pilot['status'],
            'enabled' => true, 'locked' => false, 'workflow' => $pilot['workflow'], 'sort' => $sort + 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('agents')->where('key', 'trading.pilot')->update(['archived_at' => now()]);
    }
};
