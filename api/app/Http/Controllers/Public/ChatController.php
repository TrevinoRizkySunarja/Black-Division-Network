<?php

namespace App\Http\Controllers\Public;

use Illuminate\Database\UniqueConstraintViolationException;
use App\Http\Controllers\Controller;
use App\Http\Requests\ChatMessageRequest;
use App\Http\Requests\HandoffContactRequest;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Services\Chat\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChatController extends Controller
{
    public function store(ChatMessageRequest $request, ChatService $chat): JsonResponse
    {
        return response()->json($chat->handle($request->string('session_id'), trim($request->string('message'))));
    }

    public function contact(HandoffContactRequest $request, int $conversation): JsonResponse
    {
        $conversation = $this->ownedConversation($conversation, (string) $request->input('session_id'));

        $name = trim($request->string('name'));
        $email = trim($request->string('email'));

        $conversation->update(['visitor_name' => $name, 'visitor_email' => $email, 'consent_at' => now()]);

        // The form inbox: one handoff submission per conversation (a second submit updates it).
        $lastQuestion = $conversation->messages()->where('role', 'visitor')->reorder('id', 'desc')->value('text');
        $fields = ['name' => $name, 'email' => $email, 'consent_at' => now(), 'message' => mb_substr((string) $lastQuestion, 0, 5000)];
        $key = ['form' => 'handoff', 'conversation_id' => $conversation->id];
        // A unique index on conversation_id backs this up: two submits at once still give one row.
        try {
            ContactSubmission::updateOrCreate($key, $fields);
        } catch (UniqueConstraintViolationException) {
            ContactSubmission::where($key)->update($fields);
        }

        return response()->json(['ok' => true]);
    }

    public function messages(Request $request, int $conversation): JsonResponse
    {
        $request->validate(['session_id' => ['required', 'string'], 'after_id' => ['nullable', 'integer', 'min:0']]);
        $conversation = $this->ownedConversation($conversation, (string) $request->query('session_id'));

        $messages = $conversation->messages()
            ->whereIn('role', ['bot', 'owner'])
            ->where('id', '>', (int) $request->query('after_id', 0))
            ->get(['id', 'role', 'text', 'created_at']);

        return response()->json(['data' => $messages]);
    }

    /** A visitor can only reach their own conversation; anything else looks like "not found". */
    private function ownedConversation(int $id, string $sessionId): Conversation
    {
        $conversation = Conversation::find($id);
        abort_if($conversation === null || ! hash_equals($conversation->session_id, $sessionId), 404);

        return $conversation;
    }
}
