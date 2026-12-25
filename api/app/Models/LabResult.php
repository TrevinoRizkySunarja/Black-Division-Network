<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One tested strategy from the lab. Always a whole set at a time, see App\Services\Trading\StrategyLab. */
class LabResult extends Model
{
    public $timestamps = false;

    protected $fillable = ['key', 'made_at', 'summary', 'series'];

    protected function casts(): array
    {
        return ['made_at' => 'datetime', 'summary' => 'array', 'series' => 'array'];
    }
}
