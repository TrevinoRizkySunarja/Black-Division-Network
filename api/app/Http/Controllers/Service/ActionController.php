<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\Action;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Agents may only propose knowledge-base suggestions; other actions come from Laravel itself. */
class ActionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', 'in:kb_suggestion'],
            'payload' => ['required', 'array'],
            'payload.title' => ['required', 'string', 'max:200'],
            'payload.body' => ['present', 'nullable', 'string', 'max:5000'],
            'payload.hint' => ['nullable', 'string', 'max:1000'],
            'payload.question_key' => ['required', 'string', 'max:500'],
            'proposed_by' => ['required', 'string', 'max:50'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $action = Action::create($data + ['status' => 'pending']);

        return response()->json(['data' => ['id' => $action->id]], 201);
    }
}
