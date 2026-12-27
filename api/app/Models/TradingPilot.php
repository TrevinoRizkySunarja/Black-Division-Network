<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The one row of the pilot. App\Services\Trading\Pilot is the only place that changes it. */
class TradingPilot extends Model
{
    protected $table = 'trading_pilot';

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['running' => 'boolean', 'revision' => 'integer', 'settings' => 'array', 'decisions' => 'array',
            'settings_at' => 'datetime', 'report_at' => 'datetime', 'started_at' => 'datetime'];
    }
}
