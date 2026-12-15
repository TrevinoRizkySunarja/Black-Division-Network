<?php

namespace App\Services\Approvals;

use App\Mail\ReplyMail;
use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

/**
 * Carries out what an owner approved. Locked + status-checked so a double tap
 * (portal and phone at once) can never send a mail twice.
 */
class ActionExecutor
{
    public function approve(Action $action, User $by, ?string $text): Action
    {
        return DB::transaction(function () use ($action, $by, $text) {
            $action = $this->lockPending($action);
            $payload = $action->payload;

            match ($action->type) {
                'chat_handoff' => $this->replyInChat($payload, $this->finalText($text, $payload)),
                'email_reply' => $this->replyByEmail($payload, $this->finalText($text, $payload)),
                'kb_suggestion' => KnowledgeEntry::create([
                    'title' => mb_substr((string) $payload['title'], 0, 200),
                    'body' => $text !== null && trim($text) !== '' ? trim($text) : (string) $payload['body'],
                    'category' => 'faq',
                    'is_active' => true,
                ]),
            };

            $action->update(['status' => 'done', 'decided_by' => $by->id, 'decided_at' => now()]);
            AgentEvent::record('owner', 'action.approved', "{$action->type} #{$action->id} approved", ['action_id' => $action->id]);

            return $action;
        });
    }

    public function reject(Action $action, User $by, string $reason): Action
    {
        return DB::transaction(function () use ($action, $by, $reason) {
            $action = $this->lockPending($action);
            $action->update(['status' => 'rejected', 'decided_by' => $by->id, 'decided_at' => now(), 'reason' => mb_substr($reason, 0, 255)]);
            AgentEvent::record('owner', 'action.rejected', "{$action->type} #{$action->id} rejected", ['action_id' => $action->id]);

            return $action;
        });
    }

    private function lockPending(Action $action): Action
    {
        $locked = Action::whereKey($action->id)->lockForUpdate()->firstOrFail();

        if ($locked->status !== 'pending') {
            throw new ActionNotPending;
        }

        return $locked;
    }

    private function finalText(?string $text, array $payload): string
    {
        $final = trim($text ?? '') !== '' ? trim($text) : trim((string) ($payload['suggested_reply'] ?? ''));

        if ($final === '') {
            throw ValidationException::withMessages(['text' => 'Write a reply before approving.']);
        }

        return $final;
    }

    private function replyInChat(array $payload, string $text): void
    {
        $conversation = Conversation::findOrFail($payload['conversation_id']);
        $conversation->messages()->create(['role' => 'owner', 'text' => $text]);
        $conversation->update(['status' => 'open']);

        if ($conversation->visitor_email) {
            Mail::to($conversation->visitor_email)->send(new ReplyMail($text, 'Antwoord van '.config('blackdivision.business_name')));
        }
    }

    private function replyByEmail(array $payload, string $text): void
    {
        Mail::to($payload['to'])->send(new ReplyMail($text, (string) ($payload['subject'] ?? 'Antwoord van '.config('blackdivision.business_name'))));
        ContactSubmission::whereKey($payload['contact_submission_id'] ?? 0)->update(['status' => 'answered']);
    }
}
