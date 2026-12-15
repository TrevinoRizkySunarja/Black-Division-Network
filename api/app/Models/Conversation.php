<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Conversation extends Model
{
    protected $fillable = ['session_id', 'status', 'visitor_name', 'visitor_email', 'consent_at', 'message_count'];

    protected $hidden = ['session_id'];

    protected function casts(): array
    {
        return ['consent_at' => 'datetime', 'message_count' => 'integer'];
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ChatMessage::class)->orderBy('id');
    }
}
