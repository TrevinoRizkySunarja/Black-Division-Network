<?php

namespace App\Http\Requests\Service;

use App\Models\PaperPosition;
use Illuminate\Foundation\Http\FormRequest;

/** Either move the stop ({stop_price}) or close the position ({exit_price, fee, reason}), never both. */
class UpdatePositionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'stop_price' => ['required_without:exit_price', 'prohibits:exit_price', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'exit_price' => ['required_without:stop_price', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'fee' => ['required_with:exit_price', 'numeric', 'min:0', 'max:1000000'],
            'reason' => ['required_with:exit_price', 'nullable', 'string', 'max:500'],
            // The agent that acts (risk, exit, hedge); defaults to risk for a stop and to the owner of the position for a close.
            'agent' => ['nullable', 'string', 'max:50', 'regex:/^[a-z0-9_-]+$/'],
        ];
    }

    public function closes(): bool
    {
        return $this->filled('exit_price');
    }
}
