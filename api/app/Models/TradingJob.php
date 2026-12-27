<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Work for the trading agents that somebody asked for. App\Services\Trading\TradingJobs is the only place that changes it. */
class TradingJob extends Model
{
    /** What a person can start. */
    public const KINDS = ['trial', 'test'];

    /** A finished round of the pilot, kept by a reset. */
    public const ROUND = 'round';

    public const STATUSES = ['queued', 'running', 'done', 'failed'];

    public const LIVE = ['queued', 'running'];

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['input' => 'array', 'progress' => 'float', 'heard_at' => 'datetime', 'finished_at' => 'datetime'];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** The list view: without the result, which can be large. */
    public function toListArray(): array
    {
        return [
            'uuid' => $this->uuid,
            'kind' => $this->kind,
            'title' => $this->title,
            'input' => $this->input,
            'status' => $this->status,
            'progress' => $this->progress,
            'error' => $this->error,
            'by' => $this->creator?->name,
            'created_at' => $this->created_at?->toJSON(),
            'finished_at' => $this->finished_at?->toJSON(),
        ];
    }

    public function toDetailArray(): array
    {
        // As objects: an empty {} from the agents must not become [].
        return $this->toListArray() + ['result' => $this->result === null ? null : json_decode($this->result)];
    }
}
