<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\PriceItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The price book. A changed price only affects new drafts: a sent proposal keeps its own amounts. */
class PriceItemController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => PriceItem::orderBy('unit', 'desc')->orderBy('name')->get()]);
    }

    public function upsert(Request $request, string $key): JsonResponse
    {
        $data = validator($request->all() + ['key' => $key], [
            'key' => ['required', 'regex:/^[a-z0-9_]{2,40}$/'],
            'name' => ['required', 'string', 'max:120'],
            'unit' => ['required', Rule::in(PriceItem::UNITS)],
            'cents' => ['required', 'integer', 'min:0', 'max:10000000'],
            'vat_bp' => ['required', Rule::in([0, 900, 2100])],
            'is_active' => ['sometimes', 'boolean'],
        ])->validate();

        return response()->json(['data' => PriceItem::updateOrCreate(['key' => $key], $data)]);
    }
}
