<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A department on the Bedrijf map (register data, written by blackdivision:sync-company). */
class Department extends Model
{
    protected $fillable = ['key', 'name', 'mission', 'sort'];

    protected function casts(): array
    {
        return ['sort' => 'integer'];
    }

    public function agents(): HasMany
    {
        return $this->hasMany(Agent::class)->orderBy('sort')->orderBy('id');
    }
}
