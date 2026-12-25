<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;

/**
 * Register rows that left the catalogue keep their history but are out of sight: every query, count, relation and
 * route lookup skips them. Only the sync looks past this, with withoutGlobalScope('archived').
 */
trait HidesArchived
{
    protected static function bootHidesArchived(): void
    {
        static::addGlobalScope('archived', fn (Builder $query) => $query->whereNull($query->getModel()->qualifyColumn('archived_at')));
    }
}
