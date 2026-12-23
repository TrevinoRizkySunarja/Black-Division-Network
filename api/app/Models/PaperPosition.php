<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A paper position. Money columns are decimal strings; the arithmetic lives in App\Services\Trading\Ledger.
 * Shorts are simulated with P&L-only (margin-style) accounting.
 */
class PaperPosition extends Model
{
    public const PAIRS = ['BTC/EUR', 'ETH/EUR'];

    public const SIDES = ['long', 'short'];

    /** Prices and sizes keep 8 decimals; anything smaller would be stored as 0. */
    public const MIN_DECIMAL = '0.00000001';

    protected $fillable = [
        'account_id', 'pair', 'side', 'agent', 'size', 'entry_price', 'stop_price', 'target_price', 'exit_price',
        'fees', 'pnl', 'status', 'open_reason', 'close_reason', 'opened_at', 'closed_at',
    ];

    protected function casts(): array
    {
        return [
            'size' => 'decimal:8',
            'entry_price' => 'decimal:8',
            'stop_price' => 'decimal:8',
            'target_price' => 'decimal:8',
            'exit_price' => 'decimal:8',
            'fees' => 'decimal:4',
            'pnl' => 'decimal:4',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(PaperAccount::class, 'account_id');
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query->where('status', 'open');
    }

    public function isLong(): bool
    {
        return $this->side === 'long';
    }

    /** The fields every trading endpoint shows; decimals stay strings. */
    public function summary(): array
    {
        return [
            'id' => $this->id,
            'pair' => $this->pair,
            'side' => $this->side,
            'agent' => $this->agent,
            'size' => $this->size,
            'entry_price' => $this->entry_price,
            'stop_price' => $this->stop_price,
            'target_price' => $this->target_price,
            'fees' => $this->fees,
            'open_reason' => $this->open_reason,
            'opened_at' => $this->opened_at?->toJSON(),
        ];
    }
}
