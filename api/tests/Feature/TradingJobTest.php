<?php

use App\Jobs\StartTradingJob;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\CandleStat;
use App\Models\TradingJob;
use App\Models\User;
use App\Services\Company\CompanySync;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;

require_once __DIR__.'/../Fixtures/trading.php';

function jobPerson(string $level = 'edit'): User
{
    return withLevels(User::factory()->create(['role' => 'viewer', 'name' => 'Mila']), ['trading' => $level]);
}

function jobInput(array $overrides = []): array
{
    return $overrides + ['strategy' => 'ema_trend', 'market' => 'BTC/EUR', 'timeframe' => '1d', 'side' => 'long', 'params' => ['fast' => 20, 'slow' => 50]];
}

function jobStart(string $kind = 'test', ?array $input = null): TradingJob
{
    test()->actingAs(jobPerson(), 'sanctum')->postJson('/api/trading/jobs', ['kind' => $kind, 'title' => 'Regel van een klant', 'input' => $input ?? ($kind === 'trial' ? pilotSettings() : jobInput())])->assertCreated();

    return TradingJob::latest('id')->first();
}

function jobPut(TradingJob $job, array $body): TestResponse
{
    return test()->putJson("/api/service/trading/jobs/{$job->uuid}", $body, ['X-Service-Token' => 'test-service-token']);
}

function trialReport(array $overrides = []): array
{
    return $overrides + pilotReport();
}

beforeEach(function () {
    Http::fake(['agents.test/v1/trading/jobs' => Http::response(['status' => 'accepted'], 202)]);
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
});

it('a test is stored and handed to the agents', function () {
    $response = $this->actingAs(jobPerson(), 'sanctum')->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'Regel van een klant', 'input' => jobInput()])->assertCreated();

    expect($response->json('data'))->toMatchArray(['kind' => 'test', 'title' => 'Regel van een klant', 'input' => jobInput(), 'status' => 'queued', 'progress' => 0,
        'result' => null, 'error' => null, 'by' => 'Mila', 'finished_at' => null]);
    Http::assertSent(fn (Request $r) => $r->url() === 'http://agents.test/v1/trading/jobs' && $r->hasHeader('X-Service-Token', 'test-service-token')
        && $r->data() == ['job_id' => $response->json('data.uuid'), 'kind' => 'test', 'input' => jobInput()]);
    expect(AgentEvent::where('type', 'trading.job_started')->sole())->summary->toBe('Test "Regel van een klant": gestart')->department->toBe('trading');
});

it('a trial takes the same settings as the pilot', function () {
    $job = jobStart('trial');
    expect($job->kind)->toBe('trial')->and($job->input['strategies'])->toBe(pilotSettings()['strategies']);

    $this->postJson('/api/trading/jobs', ['kind' => 'trial', 'title' => 'x', 'input' => pilotSettings(['risk_per_trade' => 0.5])])->assertJsonValidationErrors('input.risk_per_trade');
    Agent::where('key', 'trading.pilot')->update(['enabled' => false]);
    $this->postJson('/api/trading/jobs', ['kind' => 'trial', 'title' => 'x', 'input' => pilotSettings()])->assertJsonValidationErrors(['kind' => 'De Pilot staat uit']);
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput()])->assertCreated();
});

it('the agents are called from the queue, not while a person waits', function () {
    Queue::fake();
    jobStart();
    Queue::assertPushed(StartTradingJob::class, 1);
    Http::assertNothingSent();
});

it('refuses a test that cannot be done', function (string $field, array $change) {
    $this->actingAs(jobPerson(), 'sanctum')->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => $change + jobInput()])->assertJsonValidationErrors($field);
    expect(TradingJob::count())->toBe(0);
    Http::assertNothingSent();
})->with([
    'rule' => ['input.strategy', ['strategy' => 'martingale']],
    'market' => ['input.market', ['market' => 'DOGE/EUR']],
    'market as a list' => ['input.market', ['market' => ['BTC/EUR']]],
    'timeframe' => ['input.timeframe', ['timeframe' => '1m']],
    'share token on 15 minutes' => ['input.timeframe', ['market' => 'SPYx/USD', 'timeframe' => '15m']],
    'share token short' => ['input.side', ['market' => 'SPYx/USD', 'side' => 'long_short']],
    'a rule for one day on days' => ['input.timeframe', ['strategy' => 'opening_range']],
    'a text as a value' => ['input.params.fast', ['params' => ['fast' => 'snel']]],
    'values without a name' => ['input.params', ['params' => [20, 50]]],
    'too many values' => ['input.params', ['params' => array_combine(array_map(fn ($i) => "p{$i}", range(1, 13)), range(1, 13))]],
    'something extra' => ['input', ['url' => 'http://169.254.169.254']],
]);

it('refuses a wrong kind, title or input', function () {
    $this->actingAs(jobPerson(), 'sanctum');
    $this->postJson('/api/trading/jobs', [])->assertJsonValidationErrors(['kind', 'title', 'input']);
    $this->postJson('/api/trading/jobs', ['kind' => 'round', 'title' => 'x', 'input' => jobInput()])->assertJsonValidationErrors('kind');
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => str_repeat('a', 161), 'input' => jobInput()])->assertJsonValidationErrors('title');
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => "a\nb", 'input' => jobInput()])->assertJsonValidationErrors('title');
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => 'alles'])->assertJsonValidationErrors('input');
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput(['params' => null])])->assertCreated()->assertJsonPath('data.input.params', null);
});

it('nobody can fill in fields that are not theirs', function () {
    $this->actingAs(jobPerson(), 'sanctum')->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput(), 'status' => 'done', 'result' => ['a' => 1], 'created_by' => 999, 'uuid' => 'x'])
        ->assertCreated()->assertJsonPath('data.status', 'queued')->assertJsonPath('data.result', null)->assertJsonPath('data.by', 'Mila');
});

it('view reads and cannot start; without a level everything is 403, also with the address', function () {
    $job = jobStart();
    $this->actingAs(jobPerson('view'), 'sanctum');
    $this->getJson('/api/trading/jobs')->assertOk();
    $this->getJson("/api/trading/jobs/{$job->uuid}")->assertOk();
    $this->getJson('/api/trading/jobs/'.fake()->uuid())->assertNotFound();
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput()])->assertForbidden();

    $this->actingAs(withLevels(User::factory()->create(['role' => 'manager']), ['ads' => 'lead']), 'sanctum');
    foreach (['jobs', "jobs/{$job->uuid}", 'jobs/'.fake()->uuid(), 'candle-stats', 'library/basics', 'library/none', 'assignments', 'pilot'] as $path) {
        $this->getJson("/api/trading/{$path}")->assertForbidden();
    }
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput()])->assertForbidden();
    $this->putJson('/api/trading/assignments/risico-1', ['done' => true])->assertForbidden();
});

it('at most 20 jobs per hour per person', function () {
    Queue::fake();
    $this->actingAs(jobPerson(), 'sanctum');
    foreach (range(1, 20) as $i) {
        $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => "x{$i}", 'input' => jobInput()])->assertCreated();
    }
    $this->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput()])->assertTooManyRequests();
    $this->actingAs(jobPerson(), 'sanctum')->postJson('/api/trading/jobs', ['kind' => 'test', 'title' => 'x', 'input' => jobInput()])->assertCreated();
});

it('when the agents do not take it, the job failed and says why', function (Closure $answer, string $reason) {
    Http::swap(new Factory);
    Http::fake(['agents.test/v1/trading/jobs' => $answer]);
    $job = jobStart();
    expect($job->status)->toBe('failed')->and($job->error)->toContain($reason)->and($job->finished_at)->not->toBeNull()
        ->and(AgentEvent::where('type', 'trading.job_failed')->sole()->summary)->toContain($reason);
})->with([
    'gone' => [fn () => throw new ConnectionException('refused'), 'niet bereikbaar'],
    'error' => [fn () => Http::response([], 500), 'niet bereikbaar'],
    'two already run' => [fn () => Http::response(['detail' => 'busy'], 429), 'al twee proeven'],
    'settings refused' => [fn () => Http::response(['detail' => 'fast must be below slow'], 422), 'namen deze instellingen niet aan'],
]);

it('progress goes up, the result is checked and kept, and an end is final', function () {
    $job = jobStart();
    $result = labResult() + ['report_text' => "# Getest\n\nGeen bewijs. Papier, geen echt geld, geen advies."];

    jobPut($job, ['status' => 'running', 'progress' => 0.5])->assertOk()->assertExactJson(['data' => ['uuid' => $job->uuid, 'status' => 'running', 'progress' => 0.5]]);
    jobPut($job, ['status' => 'running', 'progress' => 0.2])->assertOk()->assertJsonPath('data.progress', 0.5);
    jobPut($job, ['status' => 'running'])->assertOk()->assertJsonPath('data.progress', 0.5);
    jobPut($job, ['status' => 'done', 'result' => ['params' => (object) []] + $result])->assertOk()->assertJsonPath('data', ['uuid' => $job->uuid, 'status' => 'done', 'progress' => 1]);
    jobPut($job, ['status' => 'done', 'result' => ['net_return' => 9] + $result])->assertOk(); // a repeat: the first one counts
    jobPut($job, ['status' => 'running', 'progress' => 1])->assertStatus(409);
    jobPut($job, ['status' => 'failed', 'error' => 'x'])->assertStatus(409);

    $shown = $this->getJson("/api/trading/jobs/{$job->uuid}")->assertOk()->assertJsonPath('data.result.net_return', 0.031)->assertJsonPath('data.error', null)
        ->assertJsonPath('data.result.report_text', $result['report_text']);
    expect($shown->getContent())->toContain('"params":{}')
        ->and(AgentEvent::where('type', 'like', 'trading.job%')->orderBy('id')->pluck('type')->all())->toBe(['trading.job_started', 'trading.job_done']);
    $this->getJson('/api/trading/jobs')->assertJsonPath('data.0.status', 'done')->assertJsonMissingPath('data.0.result');
});

it('the agents can say that it failed', function () {
    $job = jobStart();
    jobPut($job, ['status' => 'failed', 'error' => 'Te weinig candles voor deze markt.'])->assertOk();
    jobPut($job, ['status' => 'failed', 'error' => 'iets anders'])->assertOk();
    jobPut($job, ['status' => 'done', 'result' => labResult() + ['report_text' => 'x']])->assertStatus(409);
    expect($job->fresh()->error)->toBe('Te weinig candles voor deze markt.');
});

it('refuses a result that is not what was asked for or breaks the contract', function (string $field, Closure $result) {
    $job = jobStart();
    jobPut($job, ['status' => 'done', 'result' => $result(labResult() + ['report_text' => 'x'])])->assertUnprocessable()->assertJsonValidationErrors($field);
    expect($job->fresh()->status)->toBe('queued')->and($job->fresh()->result)->toBeNull();
})->with([
    'another market' => ['result.pair', fn (array $r) => labResult(['pair' => 'ETH/EUR']) + $r],
    'another rule' => ['result.strategy', fn (array $r) => labResult(['strategy' => 'donchian']) + $r],
    'no report' => ['result.report_text', fn (array $r) => array_diff_key($r, ['report_text' => 1])],
    'proof that is none' => ['result.verdict', fn (array $r) => ['verdict' => 'strong_so_far'] + $r],
]);

it('a trial has a whole report within the settings that were asked for', function () {
    $job = jobStart('trial');
    jobPut($job, ['status' => 'done', 'result' => trialReport(['settings' => pilotSettings(['max_positions' => 6])])])->assertJsonValidationErrors('result.settings');
    // The settings never changed, so every trade must fit them.
    $trade = ['rule' => 'turtle'] + pilotReport()['trades'][0];
    jobPut($job, ['status' => 'done', 'result' => trialReport(['trades' => [$trade]])])->assertJsonValidationErrors('result.trades.0.rule');
    jobPut($job, ['status' => 'done', 'result' => trialReport(['reviews' => [pilotReview(['by' => 'claude'])]])])->assertJsonValidationErrors('result.reviews.0.by');

    jobPut($job, ['status' => 'done', 'result' => trialReport()])->assertOk();
    $this->getJson("/api/trading/jobs/{$job->uuid}")->assertJsonPath('data.result.equity', 10100);
});

it('refuses a call that is not what the contract says', function () {
    $job = jobStart();
    foreach ([['status' => 'klaar'], ['status' => 'queued'], []] as $body) {
        jobPut($job, $body)->assertUnprocessable();
    }
    jobPut($job, ['status' => 'running', 'progress' => 1.1])->assertJsonValidationErrors('progress');
    jobPut($job, ['status' => 'running', 'progress' => '0.5'])->assertJsonValidationErrors('progress');
    jobPut($job, ['status' => 'done'])->assertJsonValidationErrors('result');
    jobPut($job, ['status' => 'done', 'result' => [1, 2]])->assertJsonValidationErrors('result');
    jobPut($job, ['status' => 'failed', 'error' => str_repeat('a', 2001)])->assertJsonValidationErrors('error');
    jobPut($job, ['status' => 'running', 'title' => 'x'])->assertJsonValidationErrors('title');
    $this->putJson('/api/service/trading/jobs/'.fake()->uuid(), ['status' => 'running'], ['X-Service-Token' => 'test-service-token'])->assertNotFound();
    expect($job->fresh()->status)->toBe('queued');
});

it('the list filters on kind and refuses an unknown one', function () {
    jobStart('trial');
    jobStart();
    $this->getJson('/api/trading/jobs')->assertJsonPath('total', 2)->assertJsonPath('data.0.kind', 'test');
    $this->getJson('/api/trading/jobs?kind=trial')->assertJsonPath('total', 1)->assertJsonPath('data.0.kind', 'trial');
    $this->getJson('/api/trading/jobs?kind=round')->assertJsonPath('total', 0);
    $this->getJson('/api/trading/jobs?kind=live')->assertJsonValidationErrors('kind');
});

it('a job that stays silent for 30 minutes failed', function () {
    Queue::fake();
    $queued = jobStart();
    $running = jobStart();
    jobPut($running, ['status' => 'running', 'progress' => 0.1])->assertOk();
    $this->travel(20)->minutes();
    jobPut($running, ['status' => 'running', 'progress' => 0.4])->assertOk();
    $this->travel(11)->minutes();

    $this->artisan('blackdivision:expire-trading-jobs')->expectsOutput('Expired 1 trading jobs.')->assertSuccessful();
    expect($queued->fresh())->status->toBe('failed')->error->toContain('wachtrij')->and($running->fresh()->status)->toBe('running');
    $this->travel(20)->minutes();
    $this->artisan('blackdivision:expire-trading-jobs')->assertSuccessful();
    expect($running->fresh())->status->toBe('failed')->error->toContain('niets van zich horen');
});

it('a late start does not send a job that already failed', function () {
    Queue::fake();
    $job = jobStart();
    $job->forceFill(['status' => 'failed'])->save();
    dispatch_sync(new StartTradingJob($job->fresh()));
    Http::assertNothingSent();
});

// --- Candle patterns ---

function statsPut(array $results, ?string $madeAt = null): TestResponse
{
    return test()->putJson('/api/service/trading/candle-stats', ['made_at' => $madeAt ?? now()->toIso8601String(), 'results' => $results], ['X-Service-Token' => 'test-service-token']);
}

it('keeps the latest candle counts as a set', function () {
    $this->freezeSecond();
    $this->actingAs(jobPerson('view'), 'sanctum');
    $this->getJson('/api/trading/candle-stats')->assertOk()->assertExactJson(['made_at' => null, 'disclaimer' => 'Papier, geen echt geld, geen advies', 'results' => []]);

    statsPut([candleStat(), candleStat(['timeframe' => '4h'])])->assertOk()->assertExactJson(['data' => ['results' => 2]]);
    $never = candleStat(['pattern' => 'doji', 'count' => 0, 'mean_move' => null, 'difference' => null, 'interval' => null]);
    statsPut([$never, candleStat()])->assertOk();

    $shown = $this->getJson('/api/trading/candle-stats')->assertOk()->assertJsonPath('made_at', now()->toJSON());
    expect($shown->json('results'))->toEqual([$never, candleStat()])->and(CandleStat::count())->toBe(2)
        ->and(AgentEvent::where('type', 'trading.candle_stats')->count())->toBe(2);
});

it('refuses candle counts that break the contract and keeps the old ones', function (string $field, array $change) {
    statsPut([candleStat()])->assertOk();
    statsPut([candleStat(['pattern' => 'doji']), $change + candleStat()])->assertJsonValidationErrors("results.1{$field}");
    expect(CandleStat::pluck('pattern')->all())->toBe(['hammer']);
})->with([
    'extra' => ['.advice', ['advice' => 'koop']],
    'name' => ['.pattern', ['pattern' => '<b>hammer</b>']],
    'twice' => ['.pattern', ['pattern' => 'doji']],
    'timeframe' => ['.timeframe', ['timeframe' => '1w']],
    'count' => ['.count', ['count' => 1.5]],
    'text for a number' => ['.baseline', ['baseline' => '0.1']],
    'interval' => ['.interval', ['interval' => [1, 0]]],
    'proof from 29 cases' => ['.verdict', ['verdict' => 'weak', 'count' => 29, 'interval' => [0.1, 0.2]]],
    'proof with zero in the interval' => ['.verdict', ['verdict' => 'strong_so_far']],
    'a move without a case' => ['.mean_move', ['count' => 0]],
]);

it('refuses an empty or too long list of candle counts', function () {
    statsPut([])->assertJsonValidationErrors('results');
    statsPut(array_fill(0, 401, candleStat()))->assertJsonValidationErrors('results');
    statsPut([candleStat()], now()->addDay()->toIso8601String())->assertJsonValidationErrors('made_at');
});
