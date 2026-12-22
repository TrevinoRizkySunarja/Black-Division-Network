<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaperEquityPoint extends Model
{
    public $timestamps = false;

    protected $fillable = ['account_id', 'at', 'equity'];

    protected function casts(): array
    {
        return ['at' => 'datetime', 'equity' => 'decimal:2'];
    }
}
