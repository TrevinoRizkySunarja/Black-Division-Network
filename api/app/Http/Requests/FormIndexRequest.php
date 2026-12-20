<?php

namespace App\Http\Requests;

use App\Models\ContactSubmission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class FormIndexRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['nullable', Rule::in([...ContactSubmission::STATUSES, 'open'])], // open = new + in_progress
            'form' => ['nullable', Rule::in(ContactSubmission::FORMS)],
            // "me", "unassigned" or a user id.
            'assigned' => ['nullable', 'string', 'regex:/^(me|unassigned|\d{1,18})$/'],
            'q' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
