<?php

use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Report;
use App\Models\TradingJob;
use App\Models\TradingPilot;
use App\Models\User;
use App\Services\Company\CompanySync;
use App\Services\Trading\PilotSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

require_once __DIR__.'/../Fixtures/trading.php';

const PILOT_TOKEN = ['X-Service-Token' => 'test-service-token'];

function pilotPerson(string $level = 'lead'): User
{
    return withLevels(User::factory()->create(['role' => 'viewer']), ['trading' => $level]);
}

/** As the person who leads trading. */
function pilotLead(): void
{
    test()->actingAs(pilotPerson(), 'sanctum');
}

/** The pilot with the settings of the examples, switched on. */
function pilotOn(array $settings = []): int
{
    pilotLead();
    test()->putJson('/api/trading/pilot', ['settings' => pilotSettings($settings)])->assertOk();

    return test()->postJson('/api/trading/pilot/start')->assertOk()->assertJsonPath('running', true)->json('revision');
}

function pilotGet(): TestResponse
{
    return test()->getJson('/api/service/trading/pilot', PILOT_TOKEN)->assertOk();
}

function pilotPut(array $report, ?int $revision = null, mixed $state = ['last' => 1]): TestResponse
{
    return test()->putJson('/api/service/trading/pilot', ['revision' => $revision ?? pilotGet()->json('revision'), 'state' => $state, 'report' => $report], PILOT_TOKEN);
}

beforeEach(function () {
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
});

it('a new pilot is off, with careful settings, its limits, its instructions and the disclaimer', function () {
    $this->getJson('/api/trading/pilot')->assertUnauthorized();
    $this->actingAs(pilotPerson('view'), 'sanctum');

    $pilot = $this->getJson('/api/trading/pilot')->assertOk()->assertJson(['running' => false, 'enabled' => true, 'revision' => 1, 'report' => null, 'updated_at' => null, 'started_at' => null])
        ->assertJsonPath('disclaimer', 'Papier, geen echt geld, geen advies')->assertJsonPath('limits.risk_per_trade', ['min' => 0.0025, 'max' => 0.01])
        ->assertJsonPath('limits.markets.stocks.0', 'AAPLx/USD')->assertJsonCount(14, 'limits.strategies');
    expect($pilot->json('instructions'))->toStartWith('## Doel')
        ->and(PilotSettings::same(PilotSettings::check($pilot->json('settings')), PilotSettings::DEFAULTS))->toBeTrue()
        ->and(TradingPilot::count())->toBe(0); // looking makes nothing
});

it('only who leads trading changes the pilot', function (?string $level) {
    $person = User::factory()->create(['role' => 'manager']);
    $this->actingAs($level === null ? $person : withLevels($person, ['trading' => $level, 'ads' => 'lead']), 'sanctum');

    $this->putJson('/api/trading/pilot', ['settings' => pilotSettings()])->assertForbidden();
    foreach (['start', 'stop', 'reset', 'changes/c-1'] as $path) {
        $this->postJson("/api/trading/pilot/{$path}", ['accept' => true])->assertForbidden();
    }
    $this->getJson('/api/trading/pilot')->assertStatus($level === null ? 403 : 200);
    expect(TradingPilot::count())->toBe(0);
})->with([null, 'view', 'edit']);

it('stores settings, says what changed, and gives a new revision only for a real change', function () {
    pilotLead();
    $settings = pilotSettings(['risk_per_trade' => 0.01, 'budget' => 25000]);

    $this->putJson('/api/trading/pilot', ['settings' => $settings])->assertOk()->assertJsonPath('revision', 2)->assertJsonPath('settings.budget', 25000)
        ->assertJsonPath('settings.risk_per_trade', 0.01);
    // The same again, in another order and with numbers as a form sends them.
    $this->putJson('/api/trading/pilot', ['settings' => ['markets' => array_reverse($settings['markets']), 'risk_per_trade' => '0.01'] + $settings])
        ->assertOk()->assertJsonPath('revision', 2);

    expect(AgentEvent::where('type', 'trading.pilot_settings')->sole())->agent->toBe('owner')->department->toBe('trading')
        ->summary->toContain('Pilot: instellingen veranderd (startbedrag, markten, regels, ')->summary->toContain('risico per trade');
});

it('two people at once: the second one with an old revision gets 409', function () {
    pilotLead();
    $this->putJson('/api/trading/pilot', ['settings' => pilotSettings(), 'revision' => 1])->assertOk();
    $this->putJson('/api/trading/pilot', ['settings' => pilotSettings(['max_positions' => 6]), 'revision' => 1])->assertStatus(409)->assertJsonStructure(['message']);
    $this->getJson('/api/trading/pilot')->assertJsonPath('settings.max_positions', 2)->assertJsonPath('revision', 2);
});

it('refuses settings outside the limits', function (string $field, array $change) {
    pilotLead();
    $this->putJson('/api/trading/pilot', ['settings' => $change + pilotSettings()])->assertUnprocessable()->assertJsonValidationErrors("settings{$field}");
    expect(TradingPilot::count())->toBe(0);
})->with([
    'budget' => ['.budget', ['budget' => 999]],
    'budget too high' => ['.budget', ['budget' => 100001]],
    'risk' => ['.risk_per_trade', ['risk_per_trade' => 0.011]],
    'risk too low' => ['.risk_per_trade', ['risk_per_trade' => 0]],
    'exposure' => ['.max_exposure', ['max_exposure' => 1.1]],
    'positions' => ['.max_positions', ['max_positions' => 7]],
    'half a position' => ['.max_positions', ['max_positions' => 1.5]],
    'daily loss' => ['.daily_loss', ['daily_loss' => 0.06]],
    'drawdown' => ['.max_drawdown', ['max_drawdown' => 0.31]],
    'no market' => ['.markets', ['markets' => []]],
    'unknown market' => ['.markets.0', ['markets' => ['DOGE/EUR']]],
    'market twice' => ['.markets.0', ['markets' => ['BTC/EUR', 'BTC/EUR']]],
    'markets as an object' => ['.markets', ['markets' => ['a' => 'BTC/EUR']]],
    'unknown rule' => ['.strategies.0', ['strategies' => ['martingale']]],
    'only rules for one day' => ['.strategies', ['strategies' => ['opening_range', 'vwap_reversion']]],
    'style' => ['.style', ['style' => 'scalping']],
    'shorts' => ['.shorts', ['shorts' => 'soms']],
    'adjust' => ['.adjust', ['adjust' => 'always']],
    'something extra' => ['', ['leverage' => 10]],
    'text for a number' => ['.risk_per_trade', ['risk_per_trade' => 'veel']],
    'an array for a word' => ['.style', ['style' => ['day']]],
]);

it('refuses missing settings', function () {
    pilotLead();
    $this->putJson('/api/trading/pilot', [])->assertJsonValidationErrors('settings');
    $this->putJson('/api/trading/pilot', ['settings' => 'all'])->assertJsonValidationErrors('settings');
    $this->putJson('/api/trading/pilot', ['settings' => ['budget' => 5000]])->assertJsonValidationErrors(['settings.markets', 'settings.shorts', 'settings.review_every']);
    $this->putJson('/api/trading/pilot', ['settings' => pilotSettings(['style' => 'day', 'strategies' => ['opening_range']])])->assertOk();
});

it('start and stop are switches: pressing twice changes nothing', function () {
    pilotLead();
    $this->postJson('/api/trading/pilot/stop')->assertOk()->assertJsonPath('revision', 1);
    $this->postJson('/api/trading/pilot/start')->assertOk()->assertJsonPath('running', true)->assertJsonPath('revision', 2);
    $started = $this->postJson('/api/trading/pilot/start')->assertOk()->assertJsonPath('revision', 2)->json('started_at');
    expect($started)->not->toBeNull();
    $this->postJson('/api/trading/pilot/stop')->assertOk()->assertJsonPath('running', false)->assertJsonPath('revision', 3)->assertJsonPath('started_at', $started);

    expect(AgentEvent::where('type', 'like', 'trading.pilot%')->pluck('summary')->all())->toBe(['Pilot: aangezet (papier)', 'Pilot: uitgezet']);
});

it('the switch in the register is the last word', function () {
    $revision = pilotOn();
    pilotGet()->assertJsonPath('running', true)->assertJsonPath('instructions', Agent::where('key', 'trading.pilot')->value('workflow'));
    Agent::where('key', 'trading.pilot')->update(['enabled' => false]);

    pilotGet()->assertJsonPath('running', false);
    pilotPut(pilotReport(), $revision)->assertStatus(409);
    $this->getJson('/api/trading/pilot')->assertJsonPath('running', true)->assertJsonPath('enabled', false);
    $this->postJson('/api/trading/pilot/stop')->assertOk();
    $this->postJson('/api/trading/pilot/start')->assertJsonValidationErrors(['pilot' => 'De Pilot staat uit bij de agents']);
});

it('the service calls need the token', function () {
    $this->getJson('/api/service/trading/pilot')->assertUnauthorized();
    foreach (['pilot', 'candle-stats', 'jobs/'.fake()->uuid()] as $path) {
        $this->putJson("/api/service/trading/{$path}", [])->assertUnauthorized();
    }
});

it('keeps state and report, and gives the state back exactly as it came', function () {
    $revision = pilotOn();
    $state = '{"z":1.0,"a":{},"b":[],"tekst":" met spaties ","leeg":"","klein":1.0e-7,"getal":84321.123456789,"diep":{"x":[{"y":{}}]}}';
    $body = '{"revision":'.$revision.',"state":'.$state.',"report":'.json_encode(pilotReport()).'}';

    $this->call('PUT', '/api/service/trading/pilot', [], [], [], $this->transformHeadersToServerVars(PILOT_TOKEN + ['Accept' => 'application/json', 'Content-Type' => 'application/json']), $body)
        ->assertOk()->assertExactJson(['revision' => $revision]);

    expect(pilotGet()->getContent())->toContain('"z":1.0,"a":{},"b":[],"tekst":" met spaties ","leeg":"","klein":1.0e-7,"getal":84321.123456789,"diep":{"x":[{"y":{}}]}');
    $page = $this->getJson('/api/trading/pilot')->assertOk();
    expect($page->json('report'))->toEqual(json_decode(json_encode(pilotReport()), true))
        ->and($page->getContent())->toContain('"params":{}')
        ->and($page->json('updated_at'))->not->toBeNull()
        ->and($page->getContent())->not->toContain('met spaties') // the state is not for people
        ->and(Agent::where('key', 'trading.pilot')->value('last_run_at'))->not->toBeNull();
});

it('a report from before a change by a person gets 409 and changes nothing', function (Closure $change) {
    $revision = pilotOn();
    pilotPut(pilotReport(), $revision, ['last' => 'old'])->assertOk();
    $change();

    pilotPut(pilotReport(['now' => 'Te laat.']), $revision, ['last' => 'late'])->assertStatus(409);
    expect((string) DB::table('trading_pilot')->value('report'))->not->toContain('Te laat')
        ->and((string) DB::table('trading_pilot')->value('state'))->not->toContain('late');
})->with([
    'settings' => [fn () => test()->putJson('/api/trading/pilot', ['settings' => pilotSettings(['max_positions' => 5])])->assertOk()],
    'stop' => [fn () => test()->postJson('/api/trading/pilot/stop')->assertOk()],
    'stop and start' => [function () {
        test()->postJson('/api/trading/pilot/stop')->assertOk();
        test()->postJson('/api/trading/pilot/start')->assertOk();
    }],
    'reset' => [fn () => test()->postJson('/api/trading/pilot/reset')->assertOk()],
]);

it('a pilot that was never started takes no report', function () {
    pilotPut(pilotReport(), 1)->assertStatus(409);
    expect(TradingPilot::count())->toBe(0);
});

it('refuses a body that is not what the contract says', function (string $field, string $body) {
    pilotOn();
    $this->call('PUT', '/api/service/trading/pilot', [], [], [], $this->transformHeadersToServerVars(PILOT_TOKEN + ['Accept' => 'application/json', 'Content-Type' => 'application/json']), $body)
        ->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    'nothing' => ['body', ''],
    'broken' => ['body', '{"revision":'],
    'a list' => ['body', '[1]'],
    'revision as text' => ['revision', '{"revision":"3","state":{},"report":{}}'],
    'state as a list' => ['state', '{"revision":3,"state":[],"report":{}}'],
    'no report' => ['report', '{"revision":3,"state":{}}'],
    'something extra' => ['settings', '{"revision":3,"state":{},"report":{},"settings":{}}'],
]);

it('refuses a state over 2 MB and a report over 1 MB', function () {
    pilotOn();
    pilotPut(pilotReport(), state: ['x' => str_repeat('a', 2 * 1024 * 1024)])->assertJsonValidationErrors('state');
    pilotPut(pilotReport(['now' => str_repeat('a', 1024 * 1024)]))->assertJsonValidationErrors('report');
    pilotPut(pilotReport(), state: ['x' => str_repeat('a', 2 * 1024 * 1024 - 100)])->assertOk();
});

it('refuses a report that breaks the contract and keeps the old one', function (string $field, array $change) {
    $this->travelTo('2025-12-01');
    pilotOn();
    $this->travelTo('2025-12-21'); // everything in the report happened under these settings
    pilotPut(pilotReport())->assertOk();

    pilotPut($change + pilotReport())->assertUnprocessable()->assertJsonValidationErrors("report{$field}");
    expect($this->getJson('/api/trading/pilot')->json('report.now'))->toBe(pilotReport()['now']);
})->with(function () {
    $position = fn (array $change) => ['positions' => [$change + pilotReport()['positions'][0]]];
    $trade = fn (array $change) => ['trades' => [$change + pilotReport()['trades'][0]]];
    $market = fn (array $change) => ['markets' => [$change + pilotReport()['markets'][0]]];
    $risk = fn (array $change) => ['risk' => $change + pilotReport()['risk']];
    $review = fn (array $change) => ['reviews' => [$change + pilotReview()]];
    $change = fn (array $change) => ['reviews' => [pilotReview(['changes' => [pilotChange($change)]])]];

    return [
        'something extra' => ['.advies', ['advies' => 'koop']],
        'no disclaimer' => ['.disclaimer', ['disclaimer' => 'Gegarandeerd']],
        'other money' => ['.currency', ['currency' => 'USD']],
        'other settings' => ['.settings', ['settings' => pilotSettings(['max_positions' => 6])]],
        'equity that does not add up' => ['.equity', ['equity' => 10100.05]],
        'cash that does not add up' => ['.equity', ['cash' => 9000]],
        'a return that does not fit' => ['.net_return', ['net_return' => 0.05]],
        'a number as text' => ['.cash', ['cash' => '8000']],
        'period upside down' => ['.to', ['to' => '2024-01-01']],
        'figures without trades' => ['.win_rate', ['trades_count' => 0, 'trades' => []]],
        'more trades in the list than there were' => ['.trades_count', ['trades_count' => 0, 'win_rate' => null, 'mean_trade' => null]],
        'proof with too few trades' => ['.verdict', ['verdict' => 'weak', 'interval' => [0.001, 0.002]]],
        'proof while zero is in the interval' => ['.verdict', ['verdict' => 'strong_so_far', 'trades_count' => 40, 'interval' => [-0.001, 0.002]]],
        'unknown status' => ['.status', ['status' => 'winning']],
        'more risk than the setting' => ['.risk.per_trade', $risk(['per_trade' => 0.006])],
        'another setting than ours' => ['.risk.setting', $risk(['setting' => 0.01])],
        'above the drawdown limit and still trading' => ['.status', $risk(['drawdown' => 0.16])],
        'above the loss of a day and still trading' => ['.status', $risk(['day_loss' => 0.03])],
        'an active market that was not chosen' => ['.markets.0.market', $market(['market' => 'QQQx/USD', 'timeframe' => '1d'])],
        'a rule that was not chosen' => ['.markets.0.rule', $market(['rule' => 'turtle'])],
        'faster than the style' => ['.markets.0.timeframe', $market(['timeframe' => '1h'])],
        'a market twice' => ['.markets.1.market', ['markets' => array_fill(0, 2, pilotReport()['markets'][0])]],
        'a position without a stop' => ['.positions.0.stop', $position(['stop' => null])],
        'short while that is off' => ['.positions.0.side', $position(['side' => 'short'])],
        'a position in a market that was not chosen' => ['.positions.0.market', $position(['market' => 'QQQx/USD'])],
        'a position that is too large' => ['.positions.0.size', $position(['size' => 1])],
        'a stop that risks too much' => ['.positions.0.stop', $position(['stop' => 70000])],
        'too many positions' => ['.positions', ['cash' => 3800.0, 'positions' => array_fill(0, 3, pilotReport()['positions'][0])]],
        'a trade that ends before it starts' => ['.trades.0.out_ts', $trade(['out_ts' => 1])],
        'a time in milliseconds' => ['.trades.0.in_ts', $trade(['in_ts' => 1766016000000])],
        'too many trades' => ['.trades', ['trades_count' => 500, 'trades' => array_fill(0, 201, pilotReport()['trades'][0])]],
        'short in a share token' => ['.trades.0.side', $trade(['market' => 'SPYx/USD', 'side' => 'short'])],
        'curve out of order' => ['.equity_curve.1', ['equity_curve' => [[2, 1, 1], [1, 1, 1]]]],
        'curve too long' => ['.equity_curve', ['equity_curve' => array_map(fn ($i) => [$i, 1, 1], range(1, 401))]],
        'an id that does not fit in an address' => ['.reviews.0.id', $review(['id' => '../../users'])],
        'an unknown author' => ['.reviews.0.by', $review(['by' => 'gpt'])],
        'a review twice' => ['.reviews.1.id', ['reviews' => [pilotReview(), pilotReview()]]],
        'three changes' => ['.reviews.0.changes', $review(['changes' => [pilotChange(), pilotChange(['id' => 'c-2']), pilotChange(['id' => 'c-3'])]])],
        'a change that is not on the list' => ['.reviews.0.changes.0.kind', $change(['kind' => 'double_up'])],
        'a change with an unknown status' => ['.reviews.0.changes.0.status', $change(['status' => 'maybe'])],
        'control characters' => ['.now', ['now' => "Rustig\u{0007}"]],
        'an unknown line in the log' => ['.log.0.kind', ['log' => [['ts' => 1, 'market' => null, 'kind' => 'advice', 'text' => 'x']]]],
    ];
});

it('a position from before a change of the settings may still be there', function () {
    $this->travelTo('2026-01-10 12:00:00');
    pilotOn(['shorts' => true, 'max_positions' => 3]);
    $old = ['opened_ts' => now()->subDay()->getTimestamp()] + pilotReport()['positions'][0];
    $this->putJson('/api/trading/pilot', ['settings' => $new = pilotSettings(['markets' => ['ETH/EUR'], 'max_positions' => 1, 'max_exposure' => 0.1])])->assertOk();
    $report = pilotReport(['settings' => $new, 'positions' => [$old, $old], 'cash' => 5900.0, 'markets' => []]);

    pilotPut($report)->assertOk();
    // One that opened after it may not. Two days of room: an order can already be waiting.
    $report['positions'][1]['opened_ts'] = now()->addDays(2)->getTimestamp();
    pilotPut($report)->assertJsonValidationErrors('report.positions.1.market');
    $report['positions'][1] = ['market' => 'ETH/EUR', 'size' => 0.01, 'entry' => 2000, 'stop' => 1990] + $report['positions'][1];
    pilotPut($report)->assertJsonValidationErrors('report.positions');
});

it('right after new settings the engine gets the time to make everything fit', function () {
    $this->travelTo('2025-12-01');
    pilotOn();
    $this->travelTo('2025-12-21');
    $this->putJson('/api/trading/pilot', ['settings' => $new = pilotSettings(['strategies' => ['turtle'], 'max_drawdown' => 0.05])])->assertOk();
    $report = pilotReport(['settings' => $new, 'risk' => ['drawdown' => 0.1] + pilotReport()['risk']]);

    pilotPut($report)->assertOk();
    $this->travel(49)->hours();
    pilotPut($report)->assertJsonValidationErrors('report.status');
    pilotPut(['risk' => pilotReport()['risk']] + $report)->assertJsonValidationErrors('report.markets.0.rule');
});

it('reviews and changes come in the activity feed once', function () {
    pilotOn();
    $first = pilotReview(['changes' => [pilotChange()]]);
    pilotPut(pilotReport(['reviews' => [$first]]))->assertOk();
    pilotPut(pilotReport(['reviews' => [$first]]))->assertOk();
    pilotPut(pilotReport(['reviews' => [$first, pilotReview(['id' => 'r-2', 'by' => 'claude', 'summary' => 'Rustig. <script>alert(1)</script>'])]]))->assertOk();

    $events = AgentEvent::whereIn('type', ['trading.pilot_review', 'trading.pilot_change'])->orderBy('id')->get();
    expect($events->pluck('summary')->all())->toBe([
        'Pilot: teruggekeken. Twee trades, samen 12 euro verlies.',
        'Pilot: bijgestuurd: De helft van de toegestane daling is bereikt (7,6% van 15%).',
        'Pilot: teruggekeken. Rustig. <script>alert(1)</script>', // kept as text
    ])->and($events->pluck('agent')->unique()->all())->toBe(['pilot'])->and($events->pluck('department')->unique()->all())->toBe(['trading']);
});

it('many reviews at once give the last three', function () {
    pilotOn();
    pilotPut(pilotReport(['reviews' => array_map(fn ($i) => pilotReview(['id' => "r-{$i}", 'ts' => 1766102400 + $i, 'summary' => "Dag {$i}."]), range(1, 60))]))->assertOk();
    expect(AgentEvent::where('type', 'trading.pilot_review')->pluck('summary')->all())->toBe(['Pilot: teruggekeken. Dag 58.', 'Pilot: teruggekeken. Dag 59.', 'Pilot: teruggekeken. Dag 60.']);
});

it('a person says yes or no to a proposal, once, and the engine hears it', function () {
    $revision = pilotOn(['adjust' => 'ask']);
    $report = pilotReport(['settings' => pilotSettings(['adjust' => 'ask']), 'reviews' => [pilotReview(['changes' => [pilotChange(['status' => 'proposed']), pilotChange(['id' => 'c-2', 'status' => 'applied'])]])]]);
    pilotPut($report)->assertOk();
    expect(AgentEvent::where('type', 'trading.pilot_change')->value('summary'))->toStartWith('Pilot: voorstel, wacht op een antwoord: De helft');

    $this->postJson('/api/trading/pilot/changes/c-1', [])->assertJsonValidationErrors('accept');
    $this->postJson('/api/trading/pilot/changes/c-1', ['accept' => true])->assertOk()
        ->assertJsonPath('report.reviews.0.changes.0.status', 'accepted')->assertJsonPath('revision', $revision + 1);
    foreach (['c-1', 'c-2', 'c-9'] as $id) {
        $this->postJson("/api/trading/pilot/changes/{$id}", ['accept' => false])->assertStatus(409);
    }

    // A report that was made without the answer is late; the next one takes the answer along.
    pilotPut($report, $revision)->assertStatus(409);
    pilotGet()->assertJsonPath('decisions', [['change_id' => 'c-1', 'accept' => true]]);
    $report['reviews'][0]['changes'][0]['status'] = 'accepted';
    pilotPut($report)->assertOk();
    pilotGet()->assertJsonPath('decisions', []);
    expect(AgentEvent::where('type', 'trading.pilot_change')->latest('id')->first())->agent->toBe('owner')->summary->toStartWith('Pilot: voorstel goedgekeurd: ');
});

it('the drawdown limit switches the pilot off until a person starts it', function () {
    $revision = pilotOn();
    $stopped = pilotReport(['status' => 'stopped', 'now' => 'De daling is 15,2%; alles is gesloten.', 'positions' => [], 'cash' => 8480.0, 'equity' => 8480.0, 'net_return' => -0.152,
        'risk' => ['drawdown' => 0.152] + pilotReport()['risk']]);
    // Reached: it still has to close what is open, at the next open.
    $closing = pilotReport(['status' => 'stopped', 'now' => $stopped['now']]);
    pilotPut($closing)->assertOk();
    pilotGet()->assertJsonPath('running', true);
    pilotPut($stopped)->assertOk();

    pilotGet()->assertJsonPath('running', false);
    pilotPut($stopped, $revision)->assertStatus(409);
    expect(AgentEvent::where('type', 'trading.pilot_stopped')->sole())->agent->toBe('pilot')
        ->summary->toBe('Pilot: gestopt tot iemand hem weer aanzet. De daling is 15,2%; alles is gesloten.');

    $this->postJson('/api/trading/pilot/start')->assertOk();
    pilotGet()->assertJsonPath('running', true)->assertJsonPath('state', ['last' => 1])->assertJsonPath('revision', $revision + 1);
});

it('a start while the pilot is still closing counts, once', function () {
    $revision = pilotOn();
    $this->travel(1)->minutes();
    pilotPut(pilotReport(['status' => 'stopped']))->assertOk();
    $this->travel(1)->minutes();
    $this->postJson('/api/trading/pilot/start')->assertOk()->assertJsonPath('revision', $revision + 1)->assertJsonPath('started_at', now()->startOfSecond()->toJSON());
    $this->postJson('/api/trading/pilot/start')->assertOk()->assertJsonPath('revision', $revision + 1);
});

it('a reset keeps the old round as a job and starts empty', function () {
    pilotOn();
    $report = pilotReport(['reviews' => [pilotReview()]]);
    pilotPut($report)->assertOk();

    $this->postJson('/api/trading/pilot/reset')->assertOk()->assertJsonPath('report', null)->assertJsonPath('updated_at', null)->assertJsonPath('running', true)
        ->assertJsonPath('settings.max_positions', 2);
    pilotGet()->assertJsonPath('state', null);

    $job = TradingJob::sole();
    $kept = $this->getJson("/api/trading/jobs/{$job->uuid}")->assertOk()->assertJsonPath('data.kind', 'round')->assertJsonPath('data.title', 'Afgesloten ronde')
        ->assertJsonPath('data.status', 'done')->assertJsonPath('data.progress', 1)->assertJsonPath('data.input.max_positions', 2);
    expect($kept->json('data.result'))->toEqual(json_decode(json_encode($report), true))
        ->and(AgentEvent::where('type', 'trading.pilot_reset')->sole()->payload['job'])->toBe($job->uuid);

    // Nothing to keep: nothing happens.
    $this->postJson('/api/trading/pilot/reset')->assertOk();
    expect(TradingJob::count())->toBe(1)->and(AgentEvent::where('type', 'trading.pilot_reset')->count())->toBe(1);
});

it('when the old round cannot be kept, the reset does not happen', function () {
    pilotOn();
    pilotPut(pilotReport())->assertOk();
    TradingJob::creating(fn () => throw new RuntimeException('disk full'));

    $this->postJson('/api/trading/pilot/reset')->assertServerError();
    TradingJob::flushEventListeners();
    expect($this->getJson('/api/trading/pilot')->json('report'))->not->toBeNull();
});

it('the morning report has one line about the pilot', function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => '# Rapport'])]);
    $body = function () {
        $this->artisan('blackdivision:morning-report')->assertSuccessful();

        return Report::latest('date')->first()->body;
    };
    expect($body())->not->toContain('Pilot');

    pilotOn();
    expect($body())->toContain("## Trading (papier)\n\n- Pilot: staat aan, nog geen resultaat\n\nPapier, geen echt geld, geen advies");
    pilotPut(pilotReport())->assertOk();
    expect($body())->toContain('- Pilot (aan): € 10.100,00, +1,0% sinds het begin, vasthouden -5,0%, 1 trades');

    // Off, and old news.
    $this->postJson('/api/trading/pilot/stop')->assertOk();
    expect($body())->toContain('- Pilot (uit): €');
    $this->travel(2)->days();
    expect($body())->not->toContain('Pilot (');
});

it('the migration puts the pilot in a register that was already there', function () {
    $migration = require database_path('migrations/2026_12_26_200002_register_trading_pilot.php');
    $made = fn () => Agent::where('key', 'trading.pilot')->first()?->only(['role', 'name', 'job', 'trigger', 'tools', 'needs_approval', 'status', 'enabled', 'locked', 'workflow', 'sort', 'department_id']);
    $synced = $made();
    DB::table('agents')->where('key', 'trading.pilot')->delete();

    $migration->up();
    expect($made())->toBe($synced);

    Agent::where('key', 'trading.pilot')->update(['workflow' => 'mijn tekst']);
    $migration->down();
    expect($made())->toBeNull();
    $migration->up();
    expect($made()['workflow'])->toBe('mijn tekst');
});
