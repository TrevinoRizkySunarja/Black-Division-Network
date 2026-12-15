<?php

namespace App\Http\Requests;

use App\Models\KnowledgeEntry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class KnowledgeRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:10000'],
            'category' => ['required', Rule::in(KnowledgeEntry::CATEGORIES)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
