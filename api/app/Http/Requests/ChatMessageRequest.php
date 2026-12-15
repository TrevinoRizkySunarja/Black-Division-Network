<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ChatMessageRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'session_id' => ['required', 'string', 'between:16,64', 'regex:/^[A-Za-z0-9-]+$/'],
            'message' => ['required', 'string', 'max:1000'],
        ];
    }
}
