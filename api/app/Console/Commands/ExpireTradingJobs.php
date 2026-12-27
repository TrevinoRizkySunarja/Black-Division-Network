<?php

namespace App\Console\Commands;

use App\Services\Trading\TradingJobs;
use Illuminate\Console\Command;

class ExpireTradingJobs extends Command
{
    protected $signature = 'blackdivision:expire-trading-jobs';

    protected $description = 'Mark trials and tests as failed that gave no sign of life for 30 minutes';

    public function handle(TradingJobs $jobs): int
    {
        $this->info("Expired {$jobs->expire()} trading jobs.");

        return self::SUCCESS;
    }
}
