<?php

use App\Jobs\StartTeamRun;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Report;
use App\Models\TeamRun;
use App\Models\User;
use App\Services\Company\CompanySync;
use App\Services\Teams\TeamRuns;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;

function teamUser(string $role = 'owner'): User
{
    return User::factory()->create(['role' => $role]);
}

function teamAssignment(array $overrides = []): array
{
    return $overrides + ['department' => 'ads', 'title' => 'Najaarsactie', 'brief' => 'Schrijf drie advertenties voor een fietsenzaak.'];
}

/** A run that is queued; the agents service got the assignment. */
function teamRun(array $overrides = []): TeamRun
{
    return app(TeamRuns::class)->start(teamAssignment($overrides), teamUser());
}

function teamPut(TeamRun $run, array $body): TestResponse
{
    return test()->putJson("/api/service/team-runs/{$run->uuid}", $body, ['X-Service-Token' => 'test-service-token']);
}

function teamStep(TeamRun $run, int $position, string $status = 'done', array $overrides = []): TestResponse
{
    $role = TeamRuns::ORDER[$position];
    $chat = $run->department === 'chatbots' && in_array($role, ['tracker', 'predictor', 'commander'], true);

    return test()->putJson("/api/service/team-runs/{$run->uuid}/steps/{$position}", $overrides + [
        'role' => $role, 'agent' => $chat ? $role : "{$run->department}_{$role}", 'status' => $status,
        'output' => $status === 'done' ? "Tekst van {$role}" : null,
        'verdict' => $status === 'done' && $role === 'reflector' ? 'approved' : null,
    ], ['X-Service-Token' => 'test-service-token']);
}

function teamReview(array $overrides = []): TeamRun
{
    $run = teamRun($overrides);
    foreach (range(1, 5) as $position) {
        teamStep($run, $position)->assertOk();
    }
    teamPut($run, ['status' => 'review', 'result' => '# Drie advertenties'])->assertOk()->assertJsonPath('data', ['uuid' => $run->uuid, 'status' => 'review']);

    return $run->refresh();
}

beforeEach(function () {
    Http::fake(['agents.test/v1/team-runs' => Http::response(['status' => 'accepted'], 202), 'agents.test/v1/report' => Http::response(['markdown' => '# Rapport'])]);
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
});

it('an assignment is stored with five waiting steps and handed to the agents with their workflows', function () {
    Agent::where('key', 'ads.ads_maker')->update(['workflow' => '## Doel mijn eigen tekst']);

    $response = $this->actingAs(teamUser('manager'), 'sanctum')->postJson('/api/team-runs', teamAssignment())->assertCreated()
        ->assertJsonPath('data.department', 'ads')->assertJsonPath('data.title', 'Najaarsactie')
        ->assertJsonPath('data.status', 'queued')->assertJsonPath('data.result', null)->assertJsonPath('data.error', null)
        ->assertJsonPath('data.finished_at', null)
        ->assertJsonCount(5, 'data.steps');

    expect(collect($response->json('data.steps'))->pluck('agent', 'role')->all())->toBe([
        'tracker' => 'ads_tracker', 'predictor' => 'ads_predictor', 'commander' => 'ads_commander', 'maker' => 'ads_maker', 'reflector' => 'ads_reflector',
    ])->and($response->json('data.steps.0'))->toBe(['position' => 1, 'role' => 'tracker', 'agent' => 'ads_tracker', 'status' => 'waiting',
        'output' => null, 'verdict' => null, 'started_at' => null, 'finished_at' => null]);

    Http::assertSent(fn (Request $r) => $r->url() === 'http://agents.test/v1/team-runs'
        && $r->hasHeader('X-Service-Token', 'test-service-token')
        && $r['run_id'] === $response->json('data.uuid') && $r['department'] === 'ads' && $r['brief'] === teamAssignment()['brief']
        && array_keys($r['workflows']) === ['tracker', 'predictor', 'commander', 'maker', 'reflector']
        && $r['workflows']['maker'] === '## Doel mijn eigen tekst');
});

it('the agents are called from the queue, not while the owner waits', function () {
    Queue::fake();
    $this->actingAs(teamUser(), 'sanctum')->postJson('/api/team-runs', teamAssignment())->assertCreated();

    Queue::assertPushed(StartTeamRun::class, 1);
    Http::assertNothingSent();
});

it('chatbots works with the three agents of the live chat and two of its own', function () {
    $run = teamReview(['department' => 'chatbots']);

    expect($run->steps()->pluck('agent')->all())->toBe(['tracker', 'predictor', 'commander', 'chatbots_maker', 'chatbots_reflector']);
});

it('a viewer reads runs but cannot start or decide', function () {
    $run = teamReview();
    $this->getJson('/api/team-runs')->assertUnauthorized();
    $this->actingAs(teamUser('viewer'), 'sanctum');

    $this->getJson("/api/team-runs/{$run->uuid}")->assertOk()->assertJsonPath('data.result', '# Drie advertenties')->assertJsonCount(5, 'data.steps');
    $this->postJson('/api/team-runs', teamAssignment())->assertForbidden();
    $this->postJson("/api/team-runs/{$run->uuid}/approve")->assertForbidden();
    $this->postJson("/api/team-runs/{$run->uuid}/reject", ['reason' => 'nee'])->assertForbidden();
    expect($run->fresh()->status)->toBe('review');
});

it('the list filters on department and status and leaves out steps and result', function () {
    $review = teamReview();
    teamRun(['department' => 'books', 'title' => 'Flaptekst']);
    $this->actingAs(teamUser('viewer'), 'sanctum');

    $this->getJson('/api/team-runs')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.0.department', 'books')
        ->assertJsonMissingPath('data.0.steps')->assertJsonMissingPath('data.0.result');
    $this->getJson('/api/team-runs?department=ads')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.uuid', $review->uuid);
    $this->getJson('/api/team-runs?status=review')->assertOk()->assertJsonPath('total', 1);
    $this->getJson('/api/team-runs?status=klaar')->assertJsonValidationErrors('status');
    $this->getJson('/api/team-runs/'.fake()->uuid())->assertNotFound();
    $this->getJson('/api/team-runs/1')->assertNotFound();
});

it('refuses trading, an unknown department and a missing or too long text', function () {
    $this->actingAs(teamUser(), 'sanctum');

    $this->postJson('/api/team-runs', teamAssignment(['department' => 'trading']))->assertJsonValidationErrors('department');
    $this->postJson('/api/team-runs', teamAssignment(['department' => 'sales']))->assertJsonValidationErrors('department');
    $this->postJson('/api/team-runs', ['department' => 'ads'])->assertJsonValidationErrors(['title', 'brief']);
    $this->postJson('/api/team-runs', teamAssignment(['brief' => str_repeat('a', 4001)]))->assertJsonValidationErrors('brief');
    expect(TeamRun::count())->toBe(0);
    Http::assertNothingSent();
});

it('refuses an assignment while one of the five is switched off', function () {
    Agent::where('key', 'ads.ads_maker')->update(['enabled' => false]);

    $this->actingAs(teamUser(), 'sanctum')->postJson('/api/team-runs', teamAssignment())
        ->assertJsonValidationErrors(['department' => 'Staat uit: Maker']);
    expect(TeamRun::count())->toBe(0);
});

it('an agent switched off while the assignment was queued stops the run', function () {
    Queue::fake();
    $run = teamRun();
    Agent::where('key', 'ads.ads_reflector')->update(['enabled' => false]);

    app()->call([new StartTeamRun($run), 'handle']);

    expect($run->fresh())->status->toBe('failed')->error->toContain('Reflector');
    Http::assertNothingSent();
});

it('allows ten assignments per hour per person', function () {
    $this->actingAs(teamUser(), 'sanctum');
    foreach (range(1, 10) as $_) {
        $this->postJson('/api/team-runs', teamAssignment())->assertCreated();
    }
    $this->postJson('/api/team-runs', teamAssignment())->assertTooManyRequests();
    $this->actingAs(teamUser(), 'sanctum')->postJson('/api/team-runs', teamAssignment())->assertCreated();
});

it('fails at once with a reason when the agents are down or too busy', function (Closure $answer) {
    Http::swap(new Factory);
    Http::fake($answer);

    $this->actingAs(teamUser(), 'sanctum')->postJson('/api/team-runs', teamAssignment())->assertCreated()
        ->assertJsonPath('data.status', 'failed')->assertJsonPath('data.error', fn ($e) => str_contains($e, 'niet bereikbaar'));
    expect(AgentEvent::where('type', 'team.failed')->count())->toBe(1);
})->with([
    'down' => [fn () => throw new ConnectionException('down')],
    'busy' => [fn () => Http::response(['detail' => 'too many team runs'], 503)],
]);

it('a lost answer does not end a run the team already started', function () {
    Queue::fake();
    $run = teamRun();
    Http::swap(new Factory);
    Http::fake(function () use ($run) {
        teamPut($run, ['status' => 'running'])->assertOk();
        throw new ConnectionException('timeout');
    });

    app()->call([new StartTeamRun($run), 'handle']);

    expect($run->fresh()->status)->toBe('running');
});

it('the service token is required', function () {
    $run = teamRun();

    $this->putJson("/api/service/team-runs/{$run->uuid}", ['status' => 'running'])->assertUnauthorized();
    $this->putJson("/api/service/team-runs/{$run->uuid}/steps/1", [])->assertUnauthorized();
});

it('steps run in order and the draft waits for approval', function () {
    $run = teamRun();

    teamPut($run, ['status' => 'running'])->assertOk()->assertJsonPath('data.status', 'running');
    teamStep($run, 1, 'running')->assertOk();
    expect($run->steps()->first())->status->toBe('running')->started_at->not->toBeNull()->finished_at->toBeNull();
    teamStep($run, 2, 'running')->assertConflict(); // the Tracker is still busy
    teamPut($run, ['status' => 'review', 'result' => 'Te vroeg'])->assertConflict();
    expect($run->fresh())->status->toBe('running')->result->toBeNull();

    foreach (range(1, 5) as $position) {
        teamStep($run, $position)->assertOk();
    }
    teamPut($run, ['status' => 'review'])->assertJsonValidationErrors('result');
    teamPut($run, ['status' => 'review', 'result' => '# Klaar'])->assertOk();

    expect($run->fresh())->status->toBe('review')->result->toBe('# Klaar')->finished_at->not->toBeNull()
        ->and(Agent::where('key', 'ads.ads_maker')->first()->last_run_at)->not->toBeNull();
});

it('the reflector can send it back once', function () {
    $run = teamRun();
    foreach (range(1, 4) as $position) {
        teamStep($run, $position)->assertOk();
    }
    teamStep($run, 5, 'done', ['verdict' => null])->assertJsonValidationErrors('verdict');
    teamStep($run, 6)->assertConflict();
    teamStep($run, 5, 'done', ['verdict' => 'revise'])->assertOk();
    teamPut($run, ['status' => 'review', 'result' => 'x'])->assertConflict(); // the revision comes first
    teamStep($run, 6, 'running')->assertOk();
    teamStep($run, 6)->assertOk();
    teamStep($run, 7, 'done', ['verdict' => 'revise'])->assertOk();
    $this->putJson("/api/service/team-runs/{$run->uuid}/steps/8", [], ['X-Service-Token' => 'test-service-token'])->assertNotFound();
    teamPut($run, ['status' => 'review', 'result' => '# Met open punten'])->assertOk();

    expect($run->steps()->pluck('role', 'position')->all())->toBe(TeamRuns::ORDER)
        ->and($run->steps()->pluck('agent')->slice(5)->values()->all())->toBe(['ads_maker', 'ads_reflector']);
});

it('no revision after an approval by the reflector', function () {
    $run = teamRun();
    foreach (range(1, 5) as $position) {
        teamStep($run, $position)->assertOk();
    }

    teamStep($run, 6, 'running')->assertConflict();
    expect($run->steps()->count())->toBe(5);
});

it('rejects a step from the wrong agent, role or status', function () {
    $run = teamRun();

    teamStep($run, 1, 'done', ['agent' => 'books_tracker'])->assertJsonValidationErrors('agent');
    teamStep($run, 1, 'done', ['role' => 'maker'])->assertJsonValidationErrors('role');
    teamStep($run, 1, 'waiting')->assertJsonValidationErrors('status');
    teamStep($run, 1, 'done', ['output' => null])->assertJsonValidationErrors('output');
    teamStep($run, 1, 'done', ['verdict' => 'approved'])->assertJsonValidationErrors('verdict');
    expect($run->steps()->first()->status)->toBe('waiting');
});

it('repeating a call changes nothing', function () {
    $run = teamRun();
    teamStep($run, 1)->assertOk();
    teamStep($run, 1, 'done', ['output' => 'Een andere tekst'])->assertOk();
    teamStep($run, 1, 'running')->assertConflict();
    expect($run->steps()->first())->status->toBe('done')->output->toBe('Tekst van tracker')
        ->and(AgentEvent::where('type', 'team.step')->count())->toBe(1);

    $done = teamReview(['department' => 'books']);
    teamPut($done, ['status' => 'review', 'result' => 'Iets anders'])->assertOk();
    teamStep($done, 5)->assertOk();
    expect($done->fresh()->result)->toBe('# Drie advertenties')
        ->and(AgentEvent::where('type', 'team.review')->count())->toBe(1);
});

it('a late call cannot move a finished run backwards', function (string $status) {
    $run = teamReview();
    TeamRun::whereKey($run->id)->update(['status' => $status]);

    teamPut($run, ['status' => 'running'])->assertConflict();
    teamPut($run, ['status' => $status === 'failed' ? 'review' : 'failed', 'result' => 'x', 'error' => 'x'])->assertConflict();
    teamStep($run, 6, 'running')->assertConflict();
    expect($run->fresh())->status->toBe($status)->error->toBeNull()->result->toBe('# Drie advertenties');
})->with(['review', 'approved', 'rejected', 'failed']);

it('a failed run keeps the reason and ends the step that was running', function () {
    $run = teamRun();
    teamStep($run, 1, 'running')->assertOk();
    teamPut($run, ['status' => 'failed', 'error' => 'Het model weigerde.'])->assertOk();
    teamPut($run, ['status' => 'failed', 'error' => 'Nog eens.'])->assertOk();

    expect($run->fresh())->status->toBe('failed')->error->toBe('Het model weigerde.')->finished_at->not->toBeNull()
        ->and($run->steps()->pluck('status')->all())->toBe(['failed', 'waiting', 'waiting', 'waiting', 'waiting']);
});

it('approving marks the draft approved, once, and sends nothing', function () {
    Mail::fake();
    $run = teamReview();
    $sent = count(Http::recorded());
    $this->actingAs(teamUser('manager'), 'sanctum');

    $this->postJson("/api/team-runs/{$run->uuid}/approve")->assertOk()->assertJsonPath('data.status', 'approved')
        ->assertJsonPath('data.result', '# Drie advertenties')->assertJsonPath('data.decided_at', fn ($at) => $at !== null);
    $this->postJson("/api/team-runs/{$run->uuid}/approve")->assertConflict();
    $this->postJson("/api/team-runs/{$run->uuid}/reject", ['reason' => 'toch niet'])->assertConflict();

    expect($run->fresh()->status)->toBe('approved')->and(AgentEvent::where('type', 'team.approved')->count())->toBe(1);
    Mail::assertNothingOutgoing();
    Http::assertSentCount($sent);
});

it('rejecting needs a reason and only works on a draft that waits', function () {
    $this->actingAs(teamUser('manager'), 'sanctum');
    $this->postJson('/api/team-runs/'.teamRun()->uuid.'/approve')->assertConflict();

    $run = teamReview();
    $this->postJson("/api/team-runs/{$run->uuid}/reject")->assertJsonValidationErrors('reason');
    $this->postJson("/api/team-runs/{$run->uuid}/reject", ['reason' => 'Te druk.'])->assertOk()
        ->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.decision_note', 'Te druk.');
});

it('a run without a sign of life for 15 minutes fails', function () {
    $this->freezeTime();
    $quiet = teamRun();
    teamStep($quiet, 1, 'running')->assertOk();
    $waiting = teamReview(['department' => 'books']);
    $this->travel(14)->minutes();
    $busy = teamRun(['department' => 'data']);
    $this->artisan('blackdivision:expire-team-runs')->assertSuccessful();
    expect($quiet->fresh()->status)->toBe('running');

    $this->travel(2)->minutes();
    $this->artisan('blackdivision:expire-team-runs')->assertSuccessful();

    expect($quiet->fresh())->status->toBe('failed')->error->toContain('15 minuten')
        ->and($quiet->steps()->first()->status)->toBe('failed')
        ->and($busy->fresh()->status)->toBe('queued')
        ->and($waiting->fresh()->status)->toBe('review');
    teamStep($quiet, 1)->assertConflict();
});

it('a sign of life during the check saves the run', function () {
    $run = teamRun();
    $this->travel(16)->minutes();
    $stale = $run->fresh();
    teamStep($run, 1, 'running')->assertOk();

    $silent = fn ($query) => $query->where('heard_at', '<', now()->subMinutes(15));
    expect(app(TeamRuns::class)->fail($stale, 'te laat', $silent))->toBeFalse()
        ->and($run->fresh()->status)->toBe('running');
});

it('a queue that starts after the timeout does not wake the run up', function () {
    Queue::fake();
    $run = teamRun();
    $this->travel(16)->minutes();
    $this->artisan('blackdivision:expire-team-runs');

    app()->call([new StartTeamRun($run->fresh()), 'handle']);

    expect($run->fresh())->status->toBe('failed')->error->toContain('wachtrij');
    Http::assertNothingSent();
});

it('runs show in the activity feed and in the morning report', function () {
    teamReview();
    $failed = teamRun(['department' => 'books', 'title' => 'Flaptekst']);
    teamPut($failed, ['status' => 'failed', 'error' => 'Het budget is op.']);

    expect(AgentEvent::where('type', 'like', 'team.%')->orderBy('id')->pluck('agent', 'type')->all())->toMatchArray([
        'team.started' => 'owner', 'team.step' => 'ads_reflector', 'team.review' => 'ads_reflector', 'team.failed' => 'books_commander',
    ])->and(AgentEvent::where('type', 'team.review')->sole()->summary)->toBe('Advertising, "Najaarsactie": concept wacht op goedkeuring');

    $this->artisan('blackdivision:morning-report')->assertSuccessful();
    expect(Report::sole()->body)->toContain("## Opdrachten\n\n- Teams: 2 nieuw\n- Concept wacht op goedkeuring: 1 (Advertising)\n- Mislukt: 1 (Boekverkoop)")
        // A title can name a person, and reports are kept longer than assignments.
        ->not->toContain('Najaarsactie')->not->toContain('Flaptekst');
});
