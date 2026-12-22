<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** The paper trading account. Fake money only: there is no path to a broker or an exchange order. */
class PaperAccount extends Model
{
    protected $fillable = ['name', 'currency', 'starting_equity', 'cash', 'halted_until', 'reset_at'];

    protected function casts(): array
    {
        return [
            'starting_equity' => 'decimal:2',
            'cash' => 'decimal:2',
            'halted_until' => 'datetime',
            'reset_at' => 'datetime',
        ];
    }

    public function positions(): HasMany
    {
        return $this->hasMany(PaperPosition::class, 'account_id');
    }

    public function equityPoints(): HasMany
    {
        return $this->hasMany(PaperEquityPoint::class, 'account_id');
    }

    public function isHalted(): bool
    {
        return $this->halted_until !== null && $this->halted_until->isFuture();
    }
}
