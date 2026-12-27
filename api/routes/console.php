<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('blackdivision:morning-report')
    ->dailyAt(config('blackdivision.report_time'))
    ->timezone(config('blackdivision.timezone'));

Schedule::command('blackdivision:expire-team-runs')->everyMinute();
Schedule::command('blackdivision:expire-trading-jobs')->everyMinute();

Schedule::command('blackdivision:prune')->dailyAt('03:00')->timezone(config('blackdivision.timezone'));
