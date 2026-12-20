<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

// "Now" is 2026-12-20 10:00 Amsterdam (09:00 UTC, winter time).
beforeEach(function () {
    Carbon::setTestNow(Carbon::parse('2026-12-20 09:00:00', 'UTC'));
    $this->actingAs(User::factory()->create(['role' => 'viewer']), 'sanctum');
});

afterEach(fn () => Carbon::setTestNow());

function at(string $utc, callable $make): mixed
{
    $time = Carbon::parse($utc, 'UTC');
    $model = $make();
    $model->forceFill($model instanceof AgentEvent ? ['created_at' => $time] : ['created_at' => $time, 'updated_at' => $time])->saveQuietly();

    return $model;
}

function mkConversation(string $utc): Conversation
{
    return at($utc, fn () => Conversation::create(['session_id' => 'session-stats-'.Str::random(12)]));
}

function mkEvent(string $utc, string $type, string $summary = 'x', ?array $payload = null): AgentEvent
{
    return at($utc, fn () => AgentEvent::record('api', $type, $summary, $payload));
}

function mkAction(string $utc, string $type = 'chat_handoff', string $status = 'pending', ?string $decidedUtc = null): Action
{
    return at($utc, fn () => Action::create([
        'type' => $type, 'proposed_by' => 'commander', 'reason' => 'refund', 'status' => $status,
        'payload' => ['question' => 'secret visitor text'], 'decided_at' => $decidedUtc ? Carbon::parse($decidedUtc, 'UTC') : null,
    ]));
}

function mkContact(string $utc): ContactSubmission
{
    return at($utc, fn () => ContactSubmission::create(['name' => 'Jan Jansen', 'email' => 'jan@example.test', 'message' => 'hoi', 'consent_at' => now()]));
}

it('requires authentication', function () {
    $this->app['auth']->forgetGuards();
    $this->getJson('/api/stats')->assertUnauthorized();
});

it('can be read by a viewer and has exactly the contract keys', function () {
    $response = $this->getJson('/api/stats')->assertOk();

    expect(array_keys($response->json()))->toBe(['generated_at', 'today', 'rates', 'daily', 'actions', 'top_unanswered'])
        ->and(array_keys($response->json('today')))->toBe(['chats', 'answered', 'handed_off', 'contact_forms', 'pending_actions', 'pending_older_than_24h'])
        ->and(array_keys($response->json('rates')))->toBe(['auto_answer', 'approved_within_1h', 'handoffs_resolved'])
        ->and(array_keys($response->json('actions')))->toBe(['pending', 'done', 'rejected'])
        ->and($response->json('generated_at'))->toBe('2026-12-20T09:00:00+00:00');
});

it('counts today in Europe/Amsterdam, not UTC', function () {
    // Amsterdam day = 2026-12-19 23:00 UTC .. 2026-12-20 22:59 UTC
    mkConversation('2026-12-19 22:59:00'); // yesterday
    mkConversation('2026-12-19 23:00:00'); // today
    mkConversation('2026-12-20 08:00:00'); // today
    mkEvent('2026-12-19 22:59:00', 'chat.answered');
    mkEvent('2026-12-19 23:30:00', 'chat.answered');
    mkEvent('2026-12-20 08:00:00', 'chat.handed_off');
    mkEvent('2026-12-20 08:00:00', 'chat.unanswered');
    mkContact('2026-12-19 22:00:00');
    mkContact('2026-12-20 07:00:00');
    mkAction('2026-12-10 10:00:00'); // pending, old: still pending
    mkAction('2026-12-20 08:00:00'); // pending, fresh
    mkAction('2026-12-20 08:00:00', status: 'done', decidedUtc: '2026-12-20 08:10:00');

    $this->getJson('/api/stats')->assertOk()->assertJsonPath('today', [
        'chats' => 2, 'answered' => 1, 'handed_off' => 1, 'contact_forms' => 1, 'pending_actions' => 2, 'pending_older_than_24h' => 1,
    ]);
});

it('has 14 daily entries oldest first with zeros and midnight bucketing', function () {
    mkConversation('2026-12-19 22:59:00'); // Amsterdam 12-19 23:59
    mkConversation('2026-12-19 23:00:00'); // Amsterdam 12-20 00:00
    mkEvent('2026-12-19 22:59:30', 'chat.answered');
    mkEvent('2026-12-19 23:00:00', 'chat.handed_off');
    mkContact('2026-12-13 23:30:00'); // Amsterdam 12-14
    mkConversation('2026-12-06 22:59:00'); // Amsterdam 12-06, outside the window
    mkConversation('2026-12-06 23:00:00'); // Amsterdam 12-07, first day

    $daily = collect($this->getJson('/api/stats')->assertOk()->json('daily'));

    expect($daily)->toHaveCount(14)
        ->and($daily->first()['date'])->toBe('2026-12-07')
        ->and($daily->last()['date'])->toBe('2026-12-20')
        ->and($daily->pluck('date')->all())->toBe(collect(range(0, 13))->map(fn ($i) => Carbon::parse('2026-12-07')->addDays($i)->toDateString())->all());

    $by = $daily->keyBy('date');
    expect(array_keys($daily->first()))->toBe(['date', 'chats', 'answered', 'handed_off', 'contact_forms'])
        ->and($by['2026-12-07'])->toBe(['date' => '2026-12-07', 'chats' => 1, 'answered' => 0, 'handed_off' => 0, 'contact_forms' => 0])
        ->and($by['2026-12-19'])->toBe(['date' => '2026-12-19', 'chats' => 1, 'answered' => 1, 'handed_off' => 0, 'contact_forms' => 0])
        ->and($by['2026-12-20'])->toBe(['date' => '2026-12-20', 'chats' => 1, 'answered' => 0, 'handed_off' => 1, 'contact_forms' => 0])
        ->and($by['2026-12-14']['contact_forms'])->toBe(1)
        ->and($by['2026-12-10'])->toBe(['date' => '2026-12-10', 'chats' => 0, 'answered' => 0, 'handed_off' => 0, 'contact_forms' => 0]);
});

it('returns null rates when there is no data', function () {
    $this->getJson('/api/stats')->assertOk()->assertJsonPath('rates', ['auto_answer' => null, 'approved_within_1h' => null, 'handoffs_resolved' => null]);
});

it('computes auto answer rate over 7 days rounded to 2 decimals', function () {
    foreach (range(1, 2) as $i) {
        mkEvent('2026-12-18 10:00:00', 'chat.answered');
    }
    mkEvent('2026-12-19 10:00:00', 'chat.handed_off');
    // outside 7 days: must be ignored
    mkEvent('2026-12-01 10:00:00', 'chat.handed_off');
    mkEvent('2026-12-01 10:00:00', 'chat.handed_off');

    $this->getJson('/api/stats')->assertOk()->assertJsonPath('rates.auto_answer', 0.67);
});

it('counts approvals decided exactly 60 minutes after creation as within 1 hour', function () {
    mkAction('2026-12-18 10:00:00', status: 'done', decidedUtc: '2026-12-18 11:00:00'); // exactly 60 min
    mkAction('2026-12-18 10:00:00', status: 'done', decidedUtc: '2026-12-18 11:00:01'); // 60 min 1 s
    mkAction('2026-12-18 10:00:00', status: 'done', decidedUtc: '2026-12-18 10:05:00');
    mkAction('2026-12-18 10:00:00', status: 'rejected', decidedUtc: '2026-12-18 10:05:00'); // not done: ignored
    mkAction('2026-12-01 10:00:00', status: 'done', decidedUtc: '2026-12-01 20:00:00'); // too old

    $this->getJson('/api/stats')->assertOk()->assertJsonPath('rates.approved_within_1h', 0.67);
});

it('computes handoffs resolved from chat_handoff actions only', function () {
    mkAction('2026-12-18 10:00:00', 'chat_handoff', 'pending');
    mkAction('2026-12-18 10:00:00', 'chat_handoff', 'done', '2026-12-18 12:00:00');
    mkAction('2026-12-18 10:00:00', 'chat_handoff', 'rejected', '2026-12-18 12:00:00');
    mkAction('2026-12-18 10:00:00', 'chat_handoff', 'done', '2026-12-18 12:00:00');
    mkAction('2026-12-18 10:00:00', 'email_reply', 'pending'); // other type: ignored

    $this->getJson('/api/stats')->assertOk()->assertJsonPath('rates.handoffs_resolved', 0.75);
});

it('lists actions per column newest first, max 20, with only the allowed fields, last 7 days only', function () {
    foreach (range(1, 25) as $i) {
        mkAction(Carbon::parse('2026-12-19 00:00:00', 'UTC')->addMinutes($i)->toDateTimeString());
    }
    mkAction('2026-12-10 10:00:00'); // older than 7 days
    $done = mkAction('2026-12-18 10:00:00', status: 'done', decidedUtc: '2026-12-18 10:30:00');
    $rejected = mkAction('2026-12-18 10:00:00', status: 'rejected', decidedUtc: '2026-12-18 10:30:00');

    $actions = $this->getJson('/api/stats')->assertOk()->json('actions');

    expect($actions['pending'])->toHaveCount(20)
        ->and($actions['pending'][0]['id'])->toBeGreaterThan($actions['pending'][19]['id'])
        ->and(collect($actions['pending'])->pluck('created_at')->sortDesc()->values()->all())->toBe(collect($actions['pending'])->pluck('created_at')->all())
        ->and(array_keys($actions['pending'][0]))->toBe(['id', 'type', 'reason', 'created_at', 'decided_at'])
        ->and($actions['pending'][0]['decided_at'])->toBeNull()
        ->and($actions['done'])->toHaveCount(1)
        ->and($actions['done'][0]['id'])->toBe($done->id)
        ->and($actions['done'][0]['decided_at'])->not->toBeNull()
        ->and($actions['rejected'][0]['id'])->toBe($rejected->id)
        ->and(collect($actions['pending'])->pluck('id')->all())->not->toContain(Action::where('created_at', '2026-12-10 10:00:00')->value('id'));
});

it('groups top unanswered questions, strips the prefix, takes the newest summary, max 5', function () {
    $prefix = 'Not answered automatically: ';
    mkEvent('2026-12-15 10:00:00', 'chat.unanswered', $prefix.'Werken jullie in het weekend?', ['question_key' => 'weekend']);
    mkEvent('2026-12-16 10:00:00', 'chat.unanswered', $prefix.'Zijn jullie in het weekend open?', ['question_key' => 'weekend']);
    mkEvent('2026-12-17 10:00:00', 'chat.unanswered', $prefix.'Werken jullie ook in het weekend?', ['question_key' => 'weekend']);
    mkEvent('2026-12-17 11:00:00', 'chat.unanswered', $prefix.'Waar parkeer ik?', ['question_key' => 'parkeren']);
    mkEvent('2026-12-17 12:00:00', 'chat.unanswered', $prefix.'Waar parkeer ik?', ['question_key' => 'parkeren']);
    foreach (range(1, 5) as $i) {
        mkEvent('2026-12-18 10:00:00', 'chat.unanswered', $prefix."Vraag {$i}", ['question_key' => "k{$i}"]);
    }
    // outside the window or other type: ignored
    foreach (range(1, 9) as $i) {
        mkEvent('2026-12-01 10:00:00', 'chat.unanswered', $prefix.'Oud', ['question_key' => 'oud']);
    }
    mkEvent('2026-12-18 10:00:00', 'chat.answered', $prefix.'Nee', ['question_key' => 'weekend']);

    $top = $this->getJson('/api/stats')->assertOk()->json('top_unanswered');

    expect($top)->toHaveCount(5)
        ->and($top[0])->toBe(['question' => 'Werken jullie ook in het weekend?', 'count' => 3])
        ->and($top[1])->toBe(['question' => 'Waar parkeer ik?', 'count' => 2])
        ->and(collect($top)->pluck('question')->all())->not->toContain('Oud');
});

it('contains no personal data', function () {
    $conversation = mkConversation('2026-12-20 08:00:00');
    $conversation->update(['visitor_name' => 'Pieter Post', 'visitor_email' => 'pieter@example.test']);
    mkContact('2026-12-20 08:00:00');
    mkAction('2026-12-20 08:00:00');

    $body = $this->getJson('/api/stats')->assertOk()->getContent();

    expect($body)->not->toContain('@')
        ->and($body)->not->toContain('Jan Jansen')
        ->and($body)->not->toContain('Pieter')
        ->and($body)->not->toContain('secret visitor text');
});

it('never shows the owner\'s rejection note on the board', function () {
    $owner = User::factory()->create(['role' => 'owner']);
    $action = mkAction('2026-12-19 10:00:00');
    $action->update(['reason' => 'refund']);
    app(\App\Services\Approvals\ActionExecutor::class)->reject($action, $owner, 'Jan de Vries al gebeld op 0612345678');

    $json = $this->getJson('/api/stats')->assertOk();

    expect($json->json('actions.rejected.0.reason'))->toBe('refund')
        ->and($json->getContent())->not->toContain('Jan de Vries')->not->toContain('0612345678')
        ->and($action->fresh()->decision_note)->toBe('Jan de Vries al gebeld op 0612345678');
});

it('masks email addresses and phone numbers in top questions', function () {
    $prefix = 'Not answered automatically: ';
    mkEvent('2026-12-19 10:00:00', 'chat.unanswered', $prefix.'Mail me op jan@example.test of bel 06-12345678', ['question_key' => 'mail']);

    $question = $this->getJson('/api/stats')->json('top_unanswered.0.question');

    expect($question)->not->toContain('jan@example.test')->not->toContain('12345678')->toContain('[e-mail]')->toContain('[telefoon]');
});

it('keeps 14 distinct days across the spring DST change', function () {
    Carbon::setTestNow(Carbon::parse('2027-04-02 09:00:00', 'UTC'));
    mkConversation('2027-03-28 00:30:00'); // 01:30 CET, the night of the change

    $daily = collect($this->getJson('/api/stats')->json('daily'));

    expect($daily)->toHaveCount(14)
        ->and($daily->pluck('date')->unique())->toHaveCount(14)
        ->and($daily->firstWhere('date', '2027-03-28')['chats'])->toBe(1);
});

it('does not count chat handoff forms as contact forms', function () {
    at('2026-12-20 08:00:00', fn () => ContactSubmission::create(['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now(), 'form' => 'contact']));
    at('2026-12-20 08:30:00', fn () => ContactSubmission::create(['name' => 'B', 'email' => 'b@example.test', 'message' => 'm', 'consent_at' => now(), 'form' => 'handoff']));

    $json = $this->getJson('/api/stats')->json();

    expect($json['today']['contact_forms'])->toBe(1)
        ->and(collect($json['daily'])->last()['contact_forms'])->toBe(1);
});
