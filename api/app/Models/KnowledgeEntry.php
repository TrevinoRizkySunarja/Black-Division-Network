<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeEntry extends Model
{
    public const CATEGORIES = ['faq', 'sop', 'pricing', 'brand_voice', 'policy'];

    protected $fillable = ['title', 'body', 'category', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
