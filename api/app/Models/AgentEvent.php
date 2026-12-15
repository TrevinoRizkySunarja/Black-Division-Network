<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AgentEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['agent', 'type', 'summary', 'payload'];

    protected function casts(): array
    {
        return ['payload' => 'array'];
    }

    public static function record(string $agent, string $type, string $summary, ?array $payload = null): self
    {
        return static::create(['agent' => $agent, 'type' => $type, 'summary' => mb_substr($summary, 0, 500), 'payload' => $payload]);
    }
}
