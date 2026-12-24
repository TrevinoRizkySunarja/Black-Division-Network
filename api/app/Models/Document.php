<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Document extends Model
{
    protected $fillable = ['uuid', 'client_id', 'kind', 'status', 'current_version_id', 'kickoff_at', 'kickoff_minutes'];

    protected function casts(): array
    {
        return ['kickoff_at' => 'datetime', 'kickoff_minutes' => 'integer'];
    }

    /** @return array{at: \Illuminate\Support\Carbon, minutes: int}|null */
    public function kickoff(): ?array
    {
        return $this->kickoff_at ? ['at' => $this->kickoff_at, 'minutes' => $this->kickoff_minutes] : null;
    }

    public function getRouteKeyName(): string
    {
        return 'uuid';
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function versions(): HasMany
    {
        return $this->hasMany(DocumentVersion::class);
    }

    public function currentVersion(): BelongsTo
    {
        return $this->belongsTo(DocumentVersion::class, 'current_version_id');
    }

    public function log(): HasMany
    {
        return $this->hasMany(DocumentLog::class);
    }
}
