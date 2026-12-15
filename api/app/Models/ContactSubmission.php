<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContactSubmission extends Model
{
    protected $fillable = ['name', 'email', 'message', 'consent_at', 'status'];

    protected function casts(): array
    {
        return ['consent_at' => 'datetime'];
    }
}
