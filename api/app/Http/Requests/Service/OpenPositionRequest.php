<?php

namespace App\Http\Requests\Service;

use App\Models\PaperPosition;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A paper position from the trading engine. The side check of stop and target is in Ledger::open. */
class OpenPositionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'agent' => ['required', 'string', 'max:50', 'regex:/^[a-z0-9_-]+$/'],
            'pair' => ['required', Rule::in(PaperPosition::PAIRS)],
            'side' => ['required', Rule::in(PaperPosition::SIDES)],
            'size' => ['required', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000'],
            'entry_price' => ['required', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'stop_price' => ['required', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'target_price' => ['nullable', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'fee' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'reason' => ['required', 'string', 'max:500'],
        ];
    }
}
