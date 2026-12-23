<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use LogicException;

/** Who agreed to which exact content, and when. Written once. */
class DocumentAcceptance extends Model
{
    public $timestamps = false;

    protected $fillable = ['version_id', 'sha256', 'name', 'company', 'accepted_at', 'ip', 'user_agent'];

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('An agreement never changes.'));
        static::deleting(fn () => throw new LogicException('An agreement is never deleted.'));
    }

    protected function casts(): array
    {
        return ['accepted_at' => 'datetime'];
    }
}
