<?php

namespace App\Console\Commands;

use App\Services\Reports\ReportService;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class MorningReport extends Command
{
    protected $signature = 'blackdivision:morning-report {--date= : YYYY-MM-DD, default today in the business timezone}';

    protected $description = 'Write the one-page morning report of the last 24 hours';

    public function handle(ReportService $reports): int
    {
        $date = $this->option('date')
            ? CarbonImmutable::createFromFormat('Y-m-d', $this->option('date'), config('blackdivision.timezone'))->startOfDay()
            : $reports->today();

        $report = $reports->generate($date);
        $this->info("Report for {$report->date->toDateString()} stored.");

        return self::SUCCESS;
    }
}
