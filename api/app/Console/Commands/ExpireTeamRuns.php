<?php

namespace App\Console\Commands;

use App\Services\Teams\TeamRuns;
use Illuminate\Console\Command;

class ExpireTeamRuns extends Command
{
    protected $signature = 'blackdivision:expire-team-runs';

    protected $description = 'Mark team runs as failed that gave no sign of life for 15 minutes';

    public function handle(TeamRuns $runs): int
    {
        $this->info("Expired {$runs->expire()} team runs.");

        return self::SUCCESS;
    }
}
