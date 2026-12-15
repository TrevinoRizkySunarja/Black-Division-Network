<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;

class ConversationController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Conversation::latest('id')->paginate(20));
    }

    public function show(Conversation $conversation): JsonResponse
    {
        return response()->json(['data' => $conversation->load('messages')]);
    }
}
