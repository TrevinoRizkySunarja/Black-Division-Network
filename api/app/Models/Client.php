<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Client extends Model
{
    protected $fillable = ['company', 'contact_name', 'email', 'address', 'postcode', 'city', 'kvk', 'notes'];

    public function documents(): HasMany
    {
        return $this->hasMany(Document::class);
    }
}
