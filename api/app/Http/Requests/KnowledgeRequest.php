<?php

namespace App\Http\Requests;

use App\Models\Department;
use App\Models\KnowledgeEntry;
use App\Rules\PlainText;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class KnowledgeRequest extends FormRequest
{
    /**
     * General knowledge needs manage-knowledge (it can reach the public chat), an entry of a department needs the edit
     * level there. Moving one needs both sides.
     */
    public function authorize(): bool
    {
        $entry = $this->route('knowledge');
        $places = $entry instanceof KnowledgeEntry ? [$entry->department] : [];
        if ($places === [] || $this->has('department')) {
            $places[] = $this->input('department');
        }

        foreach ($places as $place) {
            // Anything that is not a key counts as general here; the rules below refuse it.
            if (! (is_string($place) ? $this->user()->can('edit-department', $place) : $this->user()->can('manage-knowledge'))) {
                return false;
            }
        }

        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:200', new PlainText],
            'body' => ['required', 'string', 'max:10000', new PlainText(lines: true)],
            'category' => ['required', Rule::in(KnowledgeEntry::CATEGORIES)],
            'is_active' => ['sometimes', 'boolean'],
            'department' => ['sometimes', 'nullable', 'string', function (string $attribute, mixed $value, Closure $fail) {
                if (Department::where('key', $value)->doesntExist()) {
                    $fail('Deze afdeling bestaat niet.');
                }
            }],
        ];
    }
}
