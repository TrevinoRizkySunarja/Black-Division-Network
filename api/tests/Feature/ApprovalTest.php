<?php

use App\Mail\ReplyMail;
use App\Models\Action;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;
use App\Models\User;
use Illuminate\Support\Facades\Mail;

beforeEach(function () {
    Mail::fake();
    $this->owner = User::factory()->create(['role' => 'owner']);
    $this->actingAs($this->owner, 'sanctum');
});

function handoff(?string $email = 'visitor@example.test', string $suggested = 'Hoi, we regelen het.'): Action
{
    $conversation = Conversation::create(['session_id' => 'session-approval-0001', 'status' => 'handoff', 'visitor_email' => $email, 'visitor_name' => 'Sam']);

    return Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'reason' => 'refund',
        'payload' => ['conversation_id' => $conversation->id, 'question' => 'geld terug', 'suggested_reply' => $suggested]]);
}

it('lists pending actions', function () {
    handoff();
    Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'commander', 'status' => 'done', 'payload' => ['title' => 't', 'body' => 'b', 'question_key' => 'k']]);

    $this->getJson('/api/actions?status=pending')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.type', 'chat_handoff');
});

it('approving a chat handoff adds an owner message and mails the visitor', function () {
    $action = handoff();

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk()->assertJsonPath('data.status', 'done');

    $conversation = Conversation::sole();
    expect($conversation->messages()->where('role', 'owner')->value('text'))->toBe('Hoi, we regelen het.')
        ->and($conversation->status)->toBe('open');
    Mail::assertSent(ReplyMail::class, fn (ReplyMail $m) => $m->hasTo('visitor@example.test') && $m->body === 'Hoi, we regelen het.');
    expect($action->fresh()->decided_by)->toBe($this->owner->id)->and($action->fresh()->decided_at)->not->toBeNull();
});

it('approving a handoff without visitor email adds the message and sends no mail', function () {
    $action = handoff(email: null);

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk();

    expect(Conversation::sole()->messages()->where('role', 'owner')->count())->toBe(1);
    Mail::assertNothingSent();
});

it('approving an email_reply mails the submitter and marks it answered', function () {
    $submission = ContactSubmission::create(['name' => 'Sam', 'email' => 'sam@example.test', 'message' => 'Vraag', 'consent_at' => now()]);
    $action = Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => [
        'contact_submission_id' => $submission->id, 'to' => 'sam@example.test', 'subject' => 'Re: je bericht', 'suggested_reply' => 'Dag Sam',
    ]]);

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk();

    Mail::assertSent(ReplyMail::class, fn (ReplyMail $m) => $m->hasTo('sam@example.test') && $m->subjectLine === 'Re: je bericht');
    expect($submission->fresh()->status)->toBe('answered');
});

it('owner can edit the text before approving', function () {
    $action = handoff();

    $this->postJson("/api/actions/{$action->id}/approve", ['text' => 'Aangepast antwoord'])->assertOk();

    Mail::assertSent(ReplyMail::class, fn (ReplyMail $m) => $m->body === 'Aangepast antwoord');
});

it('approving a kb_suggestion creates an active faq entry', function () {
    $action = Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'commander', 'payload' => ['title' => 'Parkeren', 'body' => 'Achter de winkel.', 'question_key' => 'parkeren']]);

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk();

    $entry = KnowledgeEntry::sole();
    expect($entry->category)->toBe('faq')->and($entry->is_active)->toBeTrue()->and($entry->body)->toBe('Achter de winkel.');
});

it('reject requires a reason and has no side effects', function () {
    $action = handoff();

    $this->postJson("/api/actions/{$action->id}/reject")->assertJsonValidationErrors('reason');
    $this->postJson("/api/actions/{$action->id}/reject", ['reason' => 'niet nodig'])->assertOk()->assertJsonPath('data.status', 'rejected');

    Mail::assertNothingSent();
    expect(Conversation::sole()->messages()->count())->toBe(0);
});

test('test_second_approve_returns_409_and_sends_once', function () {
    $action = handoff();

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk();
    $this->postJson("/api/actions/{$action->id}/approve")->assertStatus(409);
    $this->postJson("/api/actions/{$action->id}/reject", ['reason' => 'x'])->assertStatus(409);

    Mail::assertSent(ReplyMail::class, 1);
    expect(Conversation::sole()->messages()->where('role', 'owner')->count())->toBe(1);
});

it('empty final text returns 422', function () {
    $action = handoff(suggested: '');

    $this->postJson("/api/actions/{$action->id}/approve")->assertUnprocessable();
    $this->postJson("/api/actions/{$action->id}/approve", ['text' => '   '])->assertUnprocessable();
    expect($action->fresh()->status)->toBe('pending');
});

it('approval endpoints require auth', function () {
    $action = handoff();
    auth()->forgetGuards();
    $this->app['auth']->guard('sanctum')->forgetUser();

    $this->withHeaders(['Authorization' => ''])->postJson("/api/actions/{$action->id}/approve")->assertUnauthorized();
});

it('does not report a double approval as an error', function () {
    $handler = app(\Illuminate\Contracts\Debug\ExceptionHandler::class);

    expect($handler->shouldReport(new \App\Services\Approvals\ActionNotPending))->toBeFalse();
});
