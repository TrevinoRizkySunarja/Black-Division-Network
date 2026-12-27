<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** How often one candle pattern came on one timeframe, and what followed. Always a whole set at a time. */
class CandleStat extends Model
{
    public $timestamps = false;

    protected $fillable = ['pattern', 'timeframe', 'made_at', 'stat'];

    protected function casts(): array
    {
        return ['made_at' => 'datetime', 'stat' => 'array'];
    }
}
