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
 * Carries out what an owner approved.
 *
 * The action is claimed first with one conditional UPDATE (pending -> done). Only the request that
 * wins the claim runs the side effects, so a double tap (portal and phone at once) can never send a
 * mail twice. Any failure rolls the claim back, and the action is pending again.
 */
class ActionExecutor
{
    public function approve(Action $action, User $by, ?string $text, ?string $title = null): Action
    {
        return DB::transaction(function () use ($action, $by, $text, $title) {
            $action = $this->claim($action, $by, 'done');
            $payload = $action->payload;

            match ($action->type) {
                'chat_handoff' => $this->replyInChat($payload, $this->finalText($text, $payload['suggested_reply'] ?? '')),
                'email_reply' => $this->replyByEmail($payload, $this->finalText($text, $payload['suggested_reply'] ?? '')),
                // A FAQ entry goes live for the bot: it needs a real answer written by a person.
                'kb_suggestion' => KnowledgeEntry::create([
                    'title' => mb_substr(trim((string) ($title ?: $payload['title'])), 0, 200),
                    'body' => $this->finalText($text, (string) ($payload['body'] ?? '')),
                    'category' => 'faq',
                    'is_active' => true,
                ]),
            };

            AgentEvent::record('owner', 'action.approved', "{$action->type} #{$action->id} approved", ['action_id' => $action->id]);

            return $action;
        });
    }

    public function reject(Action $action, User $by, string $reason): Action
    {
        return DB::transaction(function () use ($action, $by, $reason) {
            // The owner's note goes to decision_note: the agent's reason stays as it was.
            $action = $this->claim($action, $by, 'rejected', mb_substr($reason, 0, 255));
            AgentEvent::record('owner', 'action.rejected', "{$action->type} #{$action->id} rejected", ['action_id' => $action->id]);

            return $action;
        });
    }

    private function claim(Action $action, User $by, string $status, ?string $note = null): Action
    {
        $changes = ['status' => $status, 'decided_by' => $by->id, 'decided_at' => now(), 'updated_at' => now()];
        if ($note !== null) {
            $changes['decision_note'] = $note;
        }

        $claimed = Action::whereKey($action->id)->where('status', 'pending')->update($changes);
        if ($claimed !== 1) {
            throw new ActionNotPending;
        }

        return Action::findOrFail($action->id);
    }

    private function finalText(?string $text, string $fallback): string
    {
        $final = trim($text ?? '') !== '' ? trim($text) : trim($fallback);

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

        ContactSubmission::where('form', 'handoff')->where('conversation_id', $conversation->id)
            ->whereNotIn('status', ['closed', 'spam'])->update(['status' => 'answered']);
    }

    private function replyByEmail(array $payload, string $text): void
    {
        Mail::to($payload['to'])->send(new ReplyMail($text, (string) ($payload['subject'] ?? 'Antwoord van '.config('blackdivision.business_name'))));
        ContactSubmission::whereKey($payload['contact_submission_id'] ?? 0)->whereNotIn('status', ['closed', 'spam'])->update(['status' => 'answered']);
    }
}
