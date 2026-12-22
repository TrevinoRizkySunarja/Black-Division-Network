<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeEntry extends Model
{
    public const CATEGORIES = ['faq', 'sop', 'pricing', 'brand_voice', 'policy', 'contract'];

    /** What the website chatbot may read (service knowledge ?audience=public). Never sop, brand_voice or contract. */
    public const PUBLIC_CATEGORIES = ['faq', 'pricing', 'policy'];

    protected $fillable = ['title', 'body', 'category', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
