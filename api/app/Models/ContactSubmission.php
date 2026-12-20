<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactSubmission extends Model
{
    public const STATUSES = ['new', 'in_progress', 'answered', 'closed', 'spam'];

    public const FORMS = ['contact', 'handoff'];

    protected $fillable = ['name', 'email', 'message', 'consent_at', 'status', 'form', 'assigned_to', 'conversation_id'];

    protected function casts(): array
    {
        return ['consent_at' => 'datetime', 'assigned_to' => 'integer', 'conversation_id' => 'integer'];
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }
}
