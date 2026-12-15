<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Report extends Model
{
    protected $fillable = ['date', 'body'];

    protected function casts(): array
    {
        return ['date' => 'date:Y-m-d'];
    }
}
