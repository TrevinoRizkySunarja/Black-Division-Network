<?php

use App\Mail\ReplyMail;
use App\Models\Action;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Support\SecretsCheck;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

// #1 concurrent approval on SQLite: writes take the lock at BEGIN, and waits instead of failing.
it('runs sqlite transactions in immediate mode with a busy timeout', function () {
    expect(config('database.connections.sqlite.transaction_mode'))->toBe('IMMEDIATE')
        ->and(config('database.connections.sqlite.busy_timeout'))->toBeGreaterThanOrEqual(5000);
});

it('claims the action before any side effect, so a stale copy cannot send twice', function () {
    Mail::fake();
    $owner = User::factory()->create(['role' => 'owner']);
    $conversation = Conversation::create(['session_id' => 'session-claim-000001', 'status' => 'handoff', 'visitor_email' => 'v@example.test']);
    $action = Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['conversation_id' => $conversation->id, 'suggested_reply' => 'Hoi']]);
    $stale = Action::find($action->id);
    DB::table('actions')->where('id', $action->id)->update(['status' => 'done']);

    expect(fn () => app(\App\Services\Approvals\ActionExecutor::class)->approve($stale, $owner, null))
        ->toThrow(\App\Services\Approvals\ActionNotPending::class);
    Mail::assertNothingSent();
});

// #2 FAQ suggestions need a real answer before they go live.
it('refuses to publish a kb_suggestion without an answer and lets the owner set the title', function () {
    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum');
    $action = Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'commander',
        'payload' => ['title' => 'kost een beurt 999 euro?', 'body' => '', 'hint' => 'Deze vraag kwam 3 keer binnen.', 'question_key' => 'k']]);

    $this->postJson("/api/actions/{$action->id}/approve")->assertUnprocessable();
    expect(KnowledgeEntry::count())->toBe(0)->and($action->fresh()->status)->toBe('pending');

    $this->postJson("/api/actions/{$action->id}/approve", ['text' => 'Een beurt plannen we na een kort gesprek.', 'title' => 'Onderhoudsbeurt'])->assertOk();
    $entry = KnowledgeEntry::sole();
    expect($entry->title)->toBe('Onderhoudsbeurt')->and($entry->body)->toBe('Een beurt plannen we na een kort gesprek.');
});

it('service endpoint accepts a kb_suggestion with an empty body and a hint', function () {
    $this->postJson('/api/service/actions', [
        'type' => 'kb_suggestion', 'payload' => ['title' => 't', 'body' => '', 'hint' => 'h', 'question_key' => 'k'], 'proposed_by' => 'commander', 'reason' => 'r',
    ], ['X-Service-Token' => 'test-service-token'])->assertCreated();
});

// #3 retention also covers the approval queue (it holds emails and replies).
it('prune removes decided actions older than the retention period and keeps pending ones', function () {
    $old = Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'status' => 'done', 'payload' => ['to' => 'old@example.test']]);
    $old->forceFill(['created_at' => now()->subDays(91), 'decided_at' => now()->subDays(91)])->saveQuietly();
    $oldPending = Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['suggested_reply' => 'x']]);
    $oldPending->forceFill(['created_at' => now()->subDays(91)])->saveQuietly();
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'status' => 'rejected', 'decided_at' => now(), 'payload' => ['to' => 'new@example.test']]);

    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(Action::pluck('id')->sort()->values()->all())->not->toContain($old->id)->toContain($oldPending->id)
        ->and(Action::count())->toBe(2);
});

// #4 plain-text mail must not contain HTML entities.
it('reply mail keeps apostrophes and ampersands as typed', function () {
    (new ReplyMail("Zo'n afspraak, prijs & tijd", 'Onderwerp'))->assertSeeInText("Zo'n afspraak, prijs & tijd", false);
});

// #5 unsafe defaults are refused outside local/testing.
it('refuses placeholder or short secrets in production', function () {
    expect(fn () => SecretsCheck::assertSafe('production', ['BD_SERVICE_TOKEN' => 'change-me-service-token']))->toThrow(RuntimeException::class);
    expect(fn () => SecretsCheck::assertSafe('production', ['BD_WIDGET_KEY' => 'short']))->toThrow(RuntimeException::class);
    SecretsCheck::assertSafe('production', ['BD_SERVICE_TOKEN' => str_repeat('a1', 20)]);
    SecretsCheck::assertSafe('local', ['BD_SERVICE_TOKEN' => 'change-me-service-token']);
    expect(true)->toBeTrue();
});

it('does not seed the demo owner in production', function () {
    app()->detectEnvironment(fn () => 'production');
    app(\Database\Seeders\DatabaseSeeder::class)->run();
    expect(User::where('email', 'owner@example.test')->exists())->toBeFalse();
    app()->detectEnvironment(fn () => 'testing');
});

// #6 removing a team member revokes their access.
it('owner can remove a team member, which revokes their tokens', function () {
    $owner = User::factory()->create(['role' => 'owner']);
    $leaver = User::factory()->create(['role' => 'manager']);
    $leaver->createToken('phone');
    $this->actingAs($owner, 'sanctum');

    $this->deleteJson("/api/users/{$leaver->id}")->assertNoContent();

    expect(User::find($leaver->id))->toBeNull()
        ->and(DB::table('personal_access_tokens')->where('tokenable_id', $leaver->id)->count())->toBe(0);
});

it('owner cannot remove themselves or the last owner', function () {
    $owner = User::factory()->create(['role' => 'owner']);
    $this->actingAs($owner, 'sanctum');

    $this->deleteJson("/api/users/{$owner->id}")->assertUnprocessable();
    expect(User::find($owner->id))->not->toBeNull();
});

it('bearer tokens expire', function () {
    expect(config('sanctum.expiration'))->toBeInt()->toBeGreaterThan(0);
});

it('creates the first owner from the command line with a strong password', function () {
    $this->artisan('blackdivision:owner', ['email' => 'ceo@example.test', '--name' => 'CEO'])
        ->expectsQuestion('Password (12+ characters, letters and numbers)', 'Lange-Wachtzin-2026')
        ->assertSuccessful();

    expect(User::where('email', 'ceo@example.test')->value('role'))->toBe('owner');
});

it('refuses a weak password for the first owner', function () {
    $this->artisan('blackdivision:owner', ['email' => 'ceo@example.test'])
        ->expectsQuestion('Password (12+ characters, letters and numbers)', 'kort')
        ->assertFailed();

    expect(User::count())->toBe(0);
});

it('allows only one conversation per session id', function () {
    Conversation::create(['session_id' => 'session-unique-00001']);

    expect(fn () => Conversation::create(['session_id' => 'session-unique-00001']))
        ->toThrow(\Illuminate\Database\UniqueConstraintViolationException::class);
});
