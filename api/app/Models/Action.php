<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Action extends Model
{
    public const TYPES = ['chat_handoff', 'email_reply', 'kb_suggestion'];

    protected $fillable = ['type', 'payload', 'proposed_by', 'reason', 'decision_note', 'status', 'decided_by', 'decided_at'];

    protected function casts(): array
    {
        return ['payload' => 'array', 'decided_at' => 'datetime'];
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
