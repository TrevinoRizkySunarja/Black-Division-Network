<?php

namespace App\Http\Requests;

use App\Models\PriceItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ProposalRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:20'],
            'items.*.key' => ['required', 'string', 'distinct', Rule::exists('price_items', 'key')->where('is_active', true)],
            'items.*.quantity' => ['sometimes', 'integer', 'min:1', 'max:999'],
            'items.*.cents' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
            'items.*.reason' => ['nullable', 'string', 'max:120'],
            'intro' => ['nullable', 'string', 'max:2000'],
            'valid_days' => ['required', 'integer', 'min:1', 'max:30'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $book = PriceItem::pluck('cents', 'key');
            foreach ($this->input('items') as $i => $item) {
                if (isset($item['cents']) && (int) $item['cents'] !== $book[$item['key']] && trim($item['reason'] ?? '') === '') {
                    $validator->errors()->add("items.$i.reason", 'Dit bedrag wijkt af van het prijsboek. Geef een reden.');
                }
            }
        }];
    }
}
