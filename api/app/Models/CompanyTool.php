<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A tool in the top row of the Bedrijf map, with an honest connection status. */
class CompanyTool extends Model
{
    public const STATUSES = ['connected', 'internal', 'not_connected'];

    protected $fillable = ['key', 'name', 'status', 'note', 'sort'];

    protected function casts(): array
    {
        return ['sort' => 'integer'];
    }
}
