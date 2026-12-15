<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;

class ConversationController extends Controller
{
    public function show(Conversation $conversation): JsonResponse
    {
        return response()->json(['data' => [
            'id' => $conversation->id,
            'status' => $conversation->status,
            'messages' => $conversation->messages()->get(['role', 'text', 'created_at']),
        ]]);
    }
}
