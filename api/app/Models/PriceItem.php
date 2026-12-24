<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The price book: the only place where an amount for a client comes from. */
class PriceItem extends Model
{
    public const UNITS = ['once', 'month'];

    protected $fillable = ['key', 'name', 'unit', 'cents', 'vat_bp', 'is_active'];

    protected $attributes = ['is_active' => true];

    protected function casts(): array
    {
        return ['cents' => 'integer', 'vat_bp' => 'integer', 'is_active' => 'boolean'];
    }
}
