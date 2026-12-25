<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One assignment for one team. App\Services\Teams\TeamRuns is the only place that changes its status. */
class TeamRun extends Model
{
    public const STATUSES = ['queued', 'running', 'review', 'approved', 'rejected', 'failed'];

    /** The team is still busy with it. */
    public const LIVE = ['queued', 'running'];

    protected $fillable = ['uuid', 'department', 'title', 'brief', 'status', 'created_by', 'heard_at'];

    protected function casts(): array
    {
        return ['decided_at' => 'datetime', 'heard_at' => 'datetime', 'finished_at' => 'datetime'];
    }

    public function getRouteKeyName(): string
    {
        return 'uuid';
    }

    public function steps(): HasMany
    {
        return $this->hasMany(TeamStep::class)->orderBy('position');
    }

    public function isLive(): bool
    {
        return in_array($this->status, self::LIVE, true);
    }

    /** The list view: without the result and the steps. */
    public function toListArray(): array
    {
        return [
            'uuid' => $this->uuid,
            'department' => $this->department,
            'title' => $this->title,
            'brief' => $this->brief,
            'status' => $this->status,
            'error' => $this->error,
            'decision_note' => $this->decision_note,
            'created_at' => $this->created_at?->toJSON(),
            'finished_at' => $this->finished_at?->toJSON(),
            'decided_at' => $this->decided_at?->toJSON(),
        ];
    }

    public function toDetailArray(): array
    {
        return $this->toListArray() + [
            'result' => $this->result,
            'steps' => $this->steps()->get()->map(fn (TeamStep $step) => $step->toListArray())->all(),
        ];
    }
}
