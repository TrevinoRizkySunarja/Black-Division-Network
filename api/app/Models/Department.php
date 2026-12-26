<?php

namespace App\Models;

use App\Models\Concerns\HidesArchived;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A department on the Bedrijf map (register data, written by blackdivision:sync-company). */
class Department extends Model
{
    use HidesArchived;

    protected $fillable = ['key', 'name', 'mission', 'accent', 'for_sale', 'sort', 'archived_at'];

    protected function casts(): array
    {
        return ['sort' => 'integer', 'for_sale' => 'boolean', 'archived_at' => 'datetime', 'handbook_updated_at' => 'datetime'];
    }

    public function handbookEditor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handbook_updated_by');
    }

    public function agents(): HasMany
    {
        return $this->hasMany(Agent::class)->orderBy('sort')->orderBy('id');
    }
}
