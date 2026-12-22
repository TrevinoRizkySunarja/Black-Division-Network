<?php

namespace App\Console\Commands;

use App\Services\Company\CompanySync;
use Illuminate\Console\Command;
use Throwable;

/** Release step: write the company register catalogue (and the paper account) to the database. Safe to rerun. */
class SyncCompany extends Command
{
    protected $signature = 'blackdivision:sync-company';

    protected $description = 'Write the departments, agents, tools and the paper account from the company catalogue (idempotent)';

    public function handle(CompanySync $sync): int
    {
        try {
            $counts = $sync->run();
        } catch (Throwable $e) {
            $this->error('Company sync failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $account = $counts['paper_account'] ? 'present' : 'skipped (no paper_accounts table)';
        $this->info("Synced {$counts['departments']} departments, {$counts['agents']} agents, {$counts['tools']} tools; paper account {$account}.");

        return self::SUCCESS;
    }
}
