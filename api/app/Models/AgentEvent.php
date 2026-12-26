<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One line in the activity feed. `department` says who may see it; null is about the company as a whole. */
class AgentEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['agent', 'type', 'summary', 'payload', 'department'];

    protected static function booted(): void
    {
        // In one place for every writer, so an event can not forget where it belongs.
        static::creating(fn (self $event) => $event->department ??= self::place((string) $event->agent, (string) $event->type, $event->payload ?? []));
    }

    protected function casts(): array
    {
        return ['payload' => 'array'];
    }

    public static function record(string $agent, string $type, string $summary, ?array $payload = null): self
    {
        return static::create(['agent' => $agent, 'type' => $type, 'summary' => mb_substr($summary, 0, 500), 'payload' => $payload]);
    }

    /** The department an event is about: what it says itself, else the department of the agent. */
    private static function place(string $agent, string $type, array $payload): ?string
    {
        if (is_string($payload['department'] ?? null) && $payload['department'] !== '') {
            return mb_substr($payload['department'], 0, 40);
        }
        if (str_starts_with($type, 'trading.')) {
            return 'trading';
        }
        if ($type === 'agent.updated' && is_string($payload['agent'] ?? null) && str_contains($payload['agent'], '.')) {
            return strstr($payload['agent'], '.', true);
        }

        // Archived agents too: their department is out of sight, and so are their events.
        $found = Agent::withoutGlobalScope('archived')->where('key', 'like', "%.{$agent}")->get()
            ->filter(fn (Agent $row) => $row->slug() === $agent)
            ->sortBy(fn (Agent $row) => $row->archived_at !== null)->first();

        return $found === null ? null : strstr($found->key, '.', true);
    }
}
