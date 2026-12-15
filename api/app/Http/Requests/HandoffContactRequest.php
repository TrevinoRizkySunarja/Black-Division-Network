<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class HandoffContactRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'session_id' => ['required', 'string', 'between:16,64'],
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190'],
            'consent' => ['accepted'],
        ];
    }
}
