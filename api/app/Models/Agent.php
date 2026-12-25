<?php

namespace App\Models;

use App\Models\Concerns\HidesArchived;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One agent in the company register. `key` is "<department>.<slug>"; the slug is the name the
 * agents service already uses in agent_events.agent and actions.proposed_by.
 */
class Agent extends Model
{
    use HidesArchived;

    public const STATUSES = ['running', 'ready', 'needs_tool'];

    /** The five that every department has, in the order a job goes round. */
    public const TEAM_ROLES = ['tracker', 'predictor', 'commander', 'maker', 'reflector'];

    /** A specialist does one thing next to the team and is not part of a team run. */
    public const ROLES = [...self::TEAM_ROLES, 'specialist'];

    /**
     * Agents that can never be switched off, with the reason the UI shows ("vergrendeld: <reason>").
     * Kept in code, not in the data file, so a copy edit cannot unlock them.
     */
    public const LOCKED = [
        'tracker' => 'veiligheid',   // the website chat must keep answering
        'predictor' => 'veiligheid',
        'commander' => 'veiligheid',
        'risk' => 'veiligheid',      // trading veto
        'news' => 'veiligheid',      // loud-tape entry block
        'archivist' => 'wettelijk',  // GDPR retention clean-up
    ];

    public const JOB_MAX = 160;

    public const WORKFLOW_MAX = 5000;

    protected $fillable = [
        'department_id', 'key', 'role', 'name', 'job', 'trigger', 'tools', 'needs_approval', 'status',
        'enabled', 'locked', 'workflow', 'workflow_edited_at', 'last_run_at', 'sort', 'archived_at',
    ];

    protected function casts(): array
    {
        return [
            'tools' => 'array',
            'needs_approval' => 'boolean',
            'enabled' => 'boolean',
            'locked' => 'boolean',
            'workflow_edited_at' => 'datetime',
            'last_run_at' => 'datetime',
            'sort' => 'integer',
            'archived_at' => 'datetime',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    /** The part after the dot: "trading.risk" -> "risk". */
    public function slug(): string
    {
        return str_contains($this->key, '.') ? substr($this->key, strrpos($this->key, '.') + 1) : $this->key;
    }

    public function lockedReason(): ?string
    {
        return $this->locked ? (self::LOCKED[$this->slug()] ?? 'veiligheid') : null;
    }

    /** The fields of an agent in a department list (no workflow). */
    public function toListArray(): array
    {
        return [
            'key' => $this->key,
            'slug' => $this->slug(),
            'role' => $this->role,
            'name' => $this->name,
            'job' => $this->job,
            'trigger' => $this->trigger,
            'tools' => $this->tools ?? [],
            'needs_approval' => $this->needs_approval,
            'status' => $this->status,
            'enabled' => $this->enabled,
            'locked' => $this->locked,
            'locked_reason' => $this->lockedReason(),
            'last_run_at' => $this->last_run_at?->toIso8601String(),
        ];
    }

    /** The list fields plus department and workflow, for the agent page. */
    public function toDetailArray(): array
    {
        return $this->toListArray() + [
            'department' => $this->department->key,
            'workflow' => $this->workflow,
            'workflow_edited_at' => $this->workflow_edited_at?->toIso8601String(),
        ];
    }
}
