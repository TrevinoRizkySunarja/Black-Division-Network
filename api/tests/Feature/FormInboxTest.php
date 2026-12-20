<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;

function formUser(string $role = 'manager'): User
{
    return User::factory()->create(['role' => $role]);
}

function submission(array $attrs = []): ContactSubmission
{
    return ContactSubmission::create($attrs + [
        'name' => 'Sam', 'email' => 'sam@example.test', 'message' => 'Hoi daar', 'consent_at' => now(),
    ]);
}

beforeEach(function () {
    Mail::fake();
});

it('lists newest first, 20 per page, with the contract fields and no assignee email', function () {
    $mila = formUser('manager');
    foreach (range(1, 25) as $i) {
        submission(['message' => "bericht {$i}", 'assigned_to' => $i === 25 ? $mila->id : null]);
    }

    $res = $this->actingAs(formUser('viewer'), 'sanctum')->getJson('/api/forms')->assertOk();

    expect($res->json('data'))->toHaveCount(20)
        ->and($res->json('total'))->toBe(25)
        ->and($res->json('last_page'))->toBe(2)
        ->and($res->json('data.0.message'))->toBe('bericht 25')
        ->and($res->json('data.0.assigned_to'))->toBe(['id' => $mila->id, 'name' => $mila->name])
        ->and($res->json('data.1.assigned_to'))->toBeNull()
        ->and($res->json('data.0'))->toHaveKeys(['id', 'form', 'status', 'name', 'email', 'message', 'created_at', 'updated_at', 'conversation_id', 'assigned_to'])
        ->and($res->getContent())->not->toContain($mila->email);

    $this->getJson('/api/forms?page=2')->assertOk()->assertJsonCount(5, 'data');
});

it('filters by status, form and assignee', function () {
    $me = formUser();
    $other = formUser();
    $a = submission(['status' => 'new', 'form' => 'contact', 'assigned_to' => $me->id]);
    $b = submission(['status' => 'answered', 'form' => 'handoff', 'assigned_to' => $other->id]);
    $c = submission(['status' => 'new', 'form' => 'handoff']);
    $this->actingAs($me, 'sanctum');

    $ids = fn (string $qs) => collect($this->getJson("/api/forms?{$qs}")->assertOk()->json('data'))->pluck('id')->sort()->values()->all();

    expect($ids('status=answered'))->toBe([$b->id])
        ->and($ids('form=handoff'))->toBe([$b->id, $c->id])
        ->and($ids('assigned=me'))->toBe([$a->id])
        ->and($ids('assigned=unassigned'))->toBe([$c->id])
        ->and($ids("assigned={$other->id}"))->toBe([$b->id])
        ->and($ids('status=new&form=handoff'))->toBe([$c->id]);

    $this->getJson('/api/forms?status=bogus')->assertUnprocessable();
    $this->getJson('/api/forms?form=bogus')->assertUnprocessable();
});

it('searches name, email and message case-insensitively and caps q at 100 chars', function () {
    $a = submission(['name' => 'Annelies']);
    $b = submission(['email' => 'Zoe@Example.test']);
    $c = submission(['message' => 'Waar blijft MIJN pakket?']);
    submission(['message' => 'iets anders']);
    $this->actingAs(formUser('viewer'), 'sanctum');

    $ids = fn (string $q) => collect($this->getJson('/api/forms?q='.urlencode($q))->assertOk()->json('data'))->pluck('id')->all();

    expect($ids('annel'))->toBe([$a->id])
        ->and($ids('zoe@example'))->toBe([$b->id])
        ->and($ids('mijn PAKKET'))->toBe([$c->id]);

    $this->getJson('/api/forms?q='.str_repeat('a', 101))->assertUnprocessable();
});

it('treats like wildcards in q literally', function () {
    submission(['message' => '100% zeker']);
    submission(['message' => 'iets anders']);
    $this->actingAs(formUser('viewer'), 'sanctum');

    $this->getJson('/api/forms?q='.urlencode('%'))->assertOk()->assertJsonCount(1, 'data');
});

it('counts are team-wide, ignore the status filter and every other filter, and mine/unassigned are open only', function () {
    $me = formUser();
    $other = formUser();
    submission(['status' => 'new', 'assigned_to' => $me->id]);
    submission(['status' => 'in_progress', 'assigned_to' => $me->id]);
    submission(['status' => 'answered', 'assigned_to' => $me->id]);
    submission(['status' => 'new', 'assigned_to' => $other->id]);
    submission(['status' => 'new']);
    submission(['status' => 'in_progress']);
    submission(['status' => 'closed']);
    submission(['status' => 'spam']);
    submission(['status' => 'spam', 'assigned_to' => $other->id]);

    $expected = ['new' => 3, 'in_progress' => 2, 'answered' => 1, 'closed' => 1, 'spam' => 2, 'mine' => 2, 'unassigned' => 2];

    $this->actingAs($me, 'sanctum');
    $this->getJson('/api/forms')->assertOk()->assertJsonPath('counts', $expected);
    $this->getJson('/api/forms?status=spam&q=zzz&assigned=unassigned&form=handoff')->assertOk()
        ->assertJsonCount(0, 'data')->assertJsonPath('counts', $expected);
});

it('shows one form with its linked actions', function () {
    $conversation = Conversation::create(['session_id' => 'session-forms-000001', 'status' => 'handoff']);
    $s = submission(['form' => 'handoff', 'conversation_id' => $conversation->id]);
    $mail = Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['contact_submission_id' => $s->id, 'to' => 'x@example.test']]);
    $handoff = Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['conversation_id' => $conversation->id]]);
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['contact_submission_id' => $s->id + 99]]);
    Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['conversation_id' => $conversation->id + 99]]);

    $res = $this->actingAs(formUser('viewer'), 'sanctum')->getJson("/api/forms/{$s->id}")->assertOk();

    expect($res->json('data.id'))->toBe($s->id)
        ->and($res->json('data.conversation_id'))->toBe($conversation->id)
        ->and(collect($res->json('data.actions'))->sortBy('id')->values()->all())->toBe([
            ['id' => $mail->id, 'type' => 'email_reply', 'status' => 'pending'],
            ['id' => $handoff->id, 'type' => 'chat_handoff', 'status' => 'pending'],
        ]);
    $this->getJson('/api/forms/9999')->assertNotFound();
});

it('requires login', function () {
    $this->getJson('/api/forms')->assertUnauthorized();
    $this->getJson('/api/forms/1')->assertUnauthorized();
    $this->patchJson('/api/forms/1', ['status' => 'closed'])->assertUnauthorized();
    $this->getJson('/api/forms/assignees')->assertUnauthorized();
});

it('viewer gets 403 on PATCH and on assignees', function () {
    $s = submission();
    $this->actingAs(formUser('viewer'), 'sanctum');

    $this->patchJson("/api/forms/{$s->id}", ['status' => 'closed'])->assertForbidden();
    $this->getJson('/api/forms/assignees')->assertForbidden();
    expect($s->fresh()->status)->toBe('new');
});

it('lists assignees (manage-forms only, by name, no email)', function () {
    formUser('viewer');
    $zed = User::factory()->create(['role' => 'owner', 'name' => 'Zed']);
    $abe = User::factory()->create(['role' => 'manager', 'name' => 'Abe']);
    $dir = User::factory()->create(['role' => 'director', 'name' => 'Mila']);

    $res = $this->actingAs($abe, 'sanctum')->getJson('/api/forms/assignees')->assertOk();

    expect($res->json('data'))->toBe([
        ['id' => $abe->id, 'name' => 'Abe'], ['id' => $dir->id, 'name' => 'Mila'], ['id' => $zed->id, 'name' => 'Zed'],
    ])->and($res->getContent())->not->toContain('@');
});

it('manager can set status and assignee, and unassign with null', function () {
    $me = formUser();
    $s = submission();
    $this->actingAs($me, 'sanctum');

    $this->patchJson("/api/forms/{$s->id}", ['status' => 'in_progress', 'assigned_to' => $me->id])
        ->assertOk()
        ->assertJsonPath('data.status', 'in_progress')
        ->assertJsonPath('data.assigned_to', ['id' => $me->id, 'name' => $me->name]);

    $this->patchJson("/api/forms/{$s->id}", ['assigned_to' => null])
        ->assertOk()->assertJsonPath('data.assigned_to', null)->assertJsonPath('data.status', 'in_progress');
    expect($s->fresh()->assigned_to)->toBeNull();

    $this->patchJson("/api/forms/{$s->id}", ['status' => 'closed'])->assertOk()->assertJsonPath('data.status', 'closed');
});

it('rejects unknown statuses and assignees without manage-forms', function () {
    $s = submission();
    $viewer = formUser('viewer');
    $this->actingAs(formUser(), 'sanctum');

    $this->patchJson("/api/forms/{$s->id}", ['status' => 'bogus'])->assertUnprocessable()->assertJsonValidationErrors('status');
    $this->patchJson("/api/forms/{$s->id}", ['assigned_to' => $viewer->id])->assertUnprocessable()->assertJsonValidationErrors('assigned_to');
    $this->patchJson("/api/forms/{$s->id}", ['assigned_to' => 99999])->assertUnprocessable()->assertJsonValidationErrors('assigned_to');
    $this->patchJson("/api/forms/{$s->id}", ['assigned_to' => 'me'])->assertUnprocessable()->assertJsonValidationErrors('assigned_to');
    $this->patchJson("/api/forms/9999", ['status' => 'closed'])->assertNotFound();
    expect($s->fresh()->status)->toBe('new')->and($s->fresh()->assigned_to)->toBeNull();
});

it('logs events with ids only and no personal data', function () {
    $me = formUser();
    $s = submission(['name' => 'Geheime Naam', 'email' => 'geheim@example.test', 'message' => 'privé bericht']);
    $this->actingAs($me, 'sanctum');

    $this->patchJson("/api/forms/{$s->id}", ['status' => 'in_progress', 'assigned_to' => $me->id])->assertOk();
    // A no-op update logs nothing.
    $this->patchJson("/api/forms/{$s->id}", ['status' => 'in_progress', 'assigned_to' => $me->id])->assertOk();

    $events = AgentEvent::whereIn('type', ['form.assigned', 'form.status_changed'])->get();
    expect($events->pluck('type')->sort()->values()->all())->toBe(['form.assigned', 'form.status_changed']);
    $blob = $events->map(fn ($e) => $e->summary.json_encode($e->payload))->implode(' ');
    expect($blob)->toContain((string) $s->id)
        ->and($blob)->not->toContain('Geheime')->not->toContain('geheim@')->not->toContain($me->name)->not->toContain($me->email);
});

it('keeps the old contact-submissions endpoint working', function () {
    submission();

    $this->actingAs(formUser('viewer'), 'sanctum')->getJson('/api/contact-submissions')->assertOk()->assertJsonCount(1, 'data');
});

it('the contact form creates form=contact', function () {
    Http::fake(['agents.test/*' => Http::response([], 500)]);

    $this->postJson('/api/contact', ['name' => 'Sam', 'email' => 'sam@example.test', 'message' => 'Hoi', 'consent' => true])->assertCreated();

    expect(ContactSubmission::sole()->form)->toBe('contact')
        ->and(ContactSubmission::sole()->status)->toBe('new');
});

it('the chat handoff form creates one handoff submission with the last visitor message, and updates it on resubmit', function () {
    $conversation = Conversation::create(['session_id' => 'session-handoff-0001', 'status' => 'handoff']);
    $conversation->messages()->create(['role' => 'visitor', 'text' => 'eerste vraag']);
    $conversation->messages()->create(['role' => 'bot', 'text' => 'antwoord']);
    $conversation->messages()->create(['role' => 'visitor', 'text' => str_repeat('x', 6000)]);
    $conversation->messages()->create(['role' => 'bot', 'text' => 'een collega kijkt mee']);
    $url = "/api/chat/{$conversation->id}/contact";
    $body = ['key' => 'test-widget-key', 'session_id' => 'session-handoff-0001', 'consent' => true];

    $this->postJson($url, $body + ['name' => 'Sam', 'email' => 'sam@example.test'])->assertOk();

    $s = ContactSubmission::sole();
    expect($s->form)->toBe('handoff')->and($s->status)->toBe('new')
        ->and($s->name)->toBe('Sam')->and($s->email)->toBe('sam@example.test')
        ->and($s->conversation_id)->toBe($conversation->id)
        ->and($s->consent_at)->not->toBeNull()
        ->and(mb_strlen($s->message))->toBe(5000);

    $conversation->messages()->create(['role' => 'visitor', 'text' => 'nieuwste vraag']);
    $this->postJson($url, $body + ['name' => 'Samantha', 'email' => 'sam2@example.test'])->assertOk();

    $s = ContactSubmission::sole();
    expect($s->name)->toBe('Samantha')->and($s->email)->toBe('sam2@example.test')->and($s->message)->toBe('nieuwste vraag');
});

it('approving an email_reply marks the submission answered, but not closed or spam', function (string $status, string $expected) {
    Http::fake();
    $s = submission(['status' => $status]);
    $action = Action::create(['type' => 'email_reply', 'proposed_by' => 'commander',
        'payload' => ['contact_submission_id' => $s->id, 'to' => 'sam@example.test', 'subject' => 'Re', 'suggested_reply' => 'Hoi']]);

    $this->actingAs(formUser(), 'sanctum')->postJson("/api/actions/{$action->id}/approve")->assertOk();

    expect($s->fresh()->status)->toBe($expected);
})->with([['new', 'answered'], ['in_progress', 'answered'], ['closed', 'closed'], ['spam', 'spam']]);

it('approving a chat_handoff marks the handoff submission of that conversation answered, but not closed or spam', function (string $status, string $expected) {
    Http::fake();
    $conversation = Conversation::create(['session_id' => 'session-approve-0001', 'status' => 'handoff']);
    $handoff = submission(['form' => 'handoff', 'conversation_id' => $conversation->id, 'status' => $status]);
    $other = submission(['form' => 'contact']);
    $action = Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander',
        'payload' => ['conversation_id' => $conversation->id, 'question' => 'q', 'suggested_reply' => 'Hoi']]);

    $this->actingAs(formUser(), 'sanctum')->postJson("/api/actions/{$action->id}/approve")->assertOk();

    expect($handoff->fresh()->status)->toBe($expected)->and($other->fresh()->status)->toBe('new');
})->with([['new', 'answered'], ['in_progress', 'answered'], ['closed', 'closed'], ['spam', 'spam']]);

it('filters on all open items with status=open', function () {
    $this->actingAs(\App\Models\User::factory()->create(['role' => 'viewer']), 'sanctum');
    foreach (['new', 'in_progress', 'answered', 'closed', 'spam'] as $status) {
        \App\Models\ContactSubmission::create(['name' => "N {$status}", 'email' => "{$status}@example.test", 'message' => 'm', 'consent_at' => now(), 'status' => $status]);
    }

    $statuses = collect($this->getJson('/api/forms?status=open')->assertOk()->json('data'))->pluck('status')->sort()->values()->all();

    expect($statuses)->toBe(['in_progress', 'new']);
});

it('allows only one handoff submission per conversation in the database', function () {
    $conversation = \App\Models\Conversation::create(['session_id' => 'session-unique-handoff-1']);
    $row = ['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now(), 'form' => 'handoff', 'conversation_id' => $conversation->id];
    \App\Models\ContactSubmission::create($row);

    expect(fn () => \App\Models\ContactSubmission::create($row))->toThrow(\Illuminate\Database\UniqueConstraintViolationException::class);
});
