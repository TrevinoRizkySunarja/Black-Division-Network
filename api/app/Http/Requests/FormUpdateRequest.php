<?php

namespace App\Http\Requests;

use App\Models\ContactSubmission;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class FormUpdateRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'required', Rule::in(ContactSubmission::STATUSES)],
            // null unassigns; otherwise a user id (never "me") that holds manage-forms.
            'assigned_to' => ['sometimes', 'nullable', 'integer', function (string $attribute, mixed $value, \Closure $fail) {
                if ($value === null) {
                    return;
                }
                $user = User::find($value);
                if ($user === null || ! in_array('manage-forms', $user->abilities(), true)) {
                    $fail('This user cannot be assigned forms.');
                }
            }],
        ];
    }
}
