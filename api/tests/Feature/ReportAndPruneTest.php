<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ChatMessage;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\Report;
use App\Models\TeamRun;
use App\Models\TeamStep;
use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

it('report command stores markdown from agents', function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => "# Rapport\n- 3 chats"])]);

    $this->artisan('blackdivision:morning-report', ['--date' => '2026-12-15'])->assertSuccessful();

    expect(Report::whereDate('date', '2026-12-15')->value('body'))->toBe("# Rapport\n- 3 chats");
});

it('report command overwrites the same day instead of duplicating', function () {
    Http::fake(['agents.test/v1/report' => Http::sequence()->push(['markdown' => 'eerste'])->push(['markdown' => 'tweede'])]);

    $this->artisan('blackdivision:morning-report', ['--date' => '2026-12-15']);
    $this->artisan('blackdivision:morning-report', ['--date' => '2026-12-15']);

    expect(Report::count())->toBe(1)->and(Report::sole()->body)->toBe('tweede');
});

it('report command stores a fallback when agents are down', function () {
    Http::fake(fn () => throw new ConnectionException('down'));
    Conversation::create(['session_id' => 'session-report-00001', 'status' => 'handoff']);
    ContactSubmission::create(['name' => 'Sam', 'email' => 'sam@example.test', 'message' => 'm', 'consent_at' => now()]);
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['to' => 'x']]);

    $this->artisan('blackdivision:morning-report', ['--date' => now('Europe/Amsterdam')->toDateString()])->assertSuccessful();

    $body = Report::sole()->body;
    expect($body)->toContain('Chats: 1')->toContain('Overgedragen: 1')->toContain('Contactformulieren: 1')->toContain('Wacht op goedkeuring: 1');
});

it('generate endpoint creates todays report', function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => '# Vandaag'])]);
    $this->actingAs(User::factory()->create(['role' => 'director']), 'sanctum');
    $today = now('Europe/Amsterdam')->toDateString();

    $this->postJson('/api/reports/generate')->assertOk()->assertJsonPath('data.date', $today)->assertJsonPath('data.body', '# Vandaag');
    $this->getJson('/api/reports')->assertOk()->assertJsonPath('data.0.date', $today);
    $this->getJson("/api/reports/{$today}")->assertOk()->assertJsonPath('data.body', '# Vandaag');
    $this->getJson('/api/reports/2001-01-01')->assertNotFound();
});

it('prune removes only rows older than 90 days', function () {
    $old = Conversation::create(['session_id' => 'session-old-0000001']);
    $old->messages()->create(['role' => 'visitor', 'text' => 'oud']);
    $old->forceFill(['updated_at' => now()->subDays(91)])->saveQuietly();
    Conversation::create(['session_id' => 'session-new-0000001']);

    $oldSub = ContactSubmission::create(['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now()]);
    $oldSub->forceFill(['created_at' => now()->subDays(91)])->saveQuietly();
    ContactSubmission::create(['name' => 'B', 'email' => 'b@example.test', 'message' => 'm', 'consent_at' => now()]);

    AgentEvent::record('t', 'x', 'old')->forceFill(['created_at' => now()->subDays(91)])->save();
    AgentEvent::record('t', 'x', 'new');

    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(Conversation::pluck('session_id')->all())->toBe(['session-new-0000001'])
        ->and(ContactSubmission::pluck('name')->all())->toBe(['B'])
        ->and(AgentEvent::where('type', '!=', 'archive.pruned')->pluck('summary')->all())->toBe(['new'])
        ->and(ChatMessage::count())->toBe(0);
});

it('prune keeps conversations and submissions with a pending action', function () {
    $conversation = Conversation::create(['session_id' => 'session-pending-0001']);
    $conversation->forceFill(['updated_at' => now()->subDays(120)])->saveQuietly();
    Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['conversation_id' => $conversation->id, 'suggested_reply' => 'x']]);

    $submission = ContactSubmission::create(['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now()]);
    $submission->forceFill(['created_at' => now()->subDays(120)])->saveQuietly();
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['contact_submission_id' => $submission->id, 'to' => 'a@example.test']]);

    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(Conversation::count())->toBe(1)->and(ContactSubmission::count())->toBe(1);
});

it('prune removes ended assignments with their steps and keeps those that still wait', function () {
    $make = function (string $title, string $status, int $days) {
        $run = TeamRun::create(['uuid' => (string) Str::uuid(), 'department' => 'admin', 'title' => $title, 'brief' => 'Factuur voor een klant', 'status' => $status, 'heard_at' => now()]);
        $run->steps()->create(['position' => 1, 'role' => 'tracker', 'agent' => 'admin_tracker', 'status' => 'done', 'output' => $title]);
        $run->forceFill(['created_at' => now()->subDays($days)])->saveQuietly();
    };
    foreach (['approved', 'rejected', 'failed', 'review', 'running'] as $status) {
        $make("oud {$status}", $status, 91);
    }
    $make('nieuw approved', 'approved', 89);

    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(TeamRun::orderBy('id')->pluck('title')->all())->toBe(['oud review', 'oud running', 'nieuw approved'])
        ->and(TeamStep::orderBy('id')->pluck('output')->all())->toBe(['oud review', 'oud running', 'nieuw approved'])
        ->and(AgentEvent::where('type', 'archive.pruned')->sole()->payload['team_runs'])->toBe(3);
});

it('counts the 90 days of an assignment from the day it ended, not from the day it started', function () {
    $make = fn (string $title, string $status, array $dates) => TeamRun::create(['uuid' => (string) Str::uuid(), 'department' => 'admin', 'title' => $title, 'brief' => 'x', 'status' => $status, 'heard_at' => now()])
        ->forceFill(['created_at' => now()->subDays(100), ...$dates])->saveQuietly();
    $make('laat goedgekeurd', 'approved', ['finished_at' => now()->subDays(100), 'decided_at' => now()->subDay()]);
    $make('lang geleden goedgekeurd', 'approved', ['finished_at' => now()->subDays(100), 'decided_at' => now()->subDays(91)]);
    $make('net mislukt', 'failed', ['finished_at' => now()->subDay()]);

    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(TeamRun::orderBy('id')->pluck('title')->all())->toBe(['laat goedgekeurd', 'net mislukt']);
});

it('schedule contains both commands at the right times', function () {
    $events = collect(app(Schedule::class)->events());

    $report = $events->first(fn ($e) => str_contains($e->command, 'blackdivision:morning-report'));
    $prune = $events->first(fn ($e) => str_contains($e->command, 'blackdivision:prune'));

    expect($report)->not->toBeNull()
        ->and($report->expression)->toBe('0 7 * * *')
        ->and($report->timezone)->toBe('Europe/Amsterdam')
        ->and($prune)->not->toBeNull()
        ->and($prune->expression)->toBe('0 3 * * *');
});

it('fallback report counts only real contact forms', function () {
    Http::fake(fn () => throw new ConnectionException('down'));
    ContactSubmission::create(['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now(), 'form' => 'contact']);
    ContactSubmission::create(['name' => 'B', 'email' => 'b@example.test', 'message' => 'm', 'consent_at' => now(), 'form' => 'handoff']);

    $this->artisan('blackdivision:morning-report', ['--date' => now('Europe/Amsterdam')->toDateString()])->assertSuccessful();

    expect(Report::sole()->body)->toContain('Contactformulieren: 1');
});
