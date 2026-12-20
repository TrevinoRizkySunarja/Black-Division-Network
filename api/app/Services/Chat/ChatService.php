<?php

namespace App\Services\Chat;

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\Conversation;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;

/** The chat rules from the design (section 5.3) on the Laravel side. */
class ChatService
{
    public function __construct(private readonly AgentClient $agents) {}

    /** @return array{conversation_id:int,status:string,reply:string,show_handoff_form:bool} */
    public function handle(string $sessionId, string $message): array
    {
        // createOrFirst relies on the unique index, so two racing first messages share one conversation.
        $conversation = Conversation::createOrFirst(['session_id' => $sessionId]);
        $previousCount = $conversation->message_count;

        $conversation->messages()->create(['role' => 'visitor', 'text' => $message]);
        $conversation->increment('message_count');

        if ($conversation->status === 'handoff') {
            return $this->respond($conversation, 'handoff', __('chat.already_handed_off', [], $this->lang()));
        }

        if ($previousCount >= config('blackdivision.max_messages_per_session')) {
            return $this->handOff($conversation, $message, __('chat.limit', [], $this->lang()), 'message limit reached', '');
        }

        try {
            $result = $this->agents->chat($conversation, $message);
        } catch (AgentUnavailable) {
            return $this->handOff($conversation, $message, __('chat.handoff', [], $this->lang()), 'agents unavailable', '');
        }

        if ($result->decision === 'answer') {
            $conversation->messages()->create(['role' => 'bot', 'text' => $result->reply]);
            AgentEvent::record('api', 'chat.answered', 'Chat answered by the bot', ['conversation_id' => $conversation->id]);

            return $this->respond($conversation, 'answered', $result->reply);
        }

        $reason = $result->flags === [] ? 'low confidence' : implode(', ', $result->flags);

        return $this->handOff($conversation, $message, $result->reply, $reason, $result->suggestedReply ?? '');
    }

    private function handOff(Conversation $conversation, string $question, string $reply, string $reason, string $suggested): array
    {
        $conversation->update(['status' => 'handoff']);
        $conversation->messages()->create(['role' => 'bot', 'text' => $reply]);

        Action::create([
            'type' => 'chat_handoff',
            'proposed_by' => 'commander',
            'reason' => $reason,
            'payload' => ['conversation_id' => $conversation->id, 'question' => $question, 'suggested_reply' => $suggested],
        ]);
        AgentEvent::record('api', 'chat.handed_off', 'Chat handed off to a person', ['conversation_id' => $conversation->id]);

        return $this->respond($conversation, 'handoff', $reply);
    }

    private function respond(Conversation $conversation, string $status, string $reply): array
    {
        return [
            'conversation_id' => $conversation->id,
            'status' => $status,
            'reply' => $reply,
            'show_handoff_form' => $status === 'handoff' && $conversation->visitor_email === null,
        ];
    }

    private function lang(): string
    {
        return (string) config('blackdivision.language', 'nl');
    }
}
