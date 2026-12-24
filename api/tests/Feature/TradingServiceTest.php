<?php

use App\Models\AgentEvent;
use App\Models\PaperAccount;
use App\Models\PaperEquityPoint;
use App\Models\PaperPosition;
use App\Services\Trading\Ledger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

function paperToken(): array
{
    return ['X-Service-Token' => 'test-service-token'];
}

function paperOpen(array $overrides = []): array
{
    return array_merge([
        'agent' => 'entry',
        'pair' => 'BTC/EUR',
        'side' => 'long',
        'size' => '2',
        'entry_price' => '100',
        'stop_price' => '98',
        'target_price' => null,
        'fee' => '0.5',
        'reason' => 'EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR',
    ], $overrides);
}

function openPaperPosition(array $overrides = []): int
{
    return test()->postJson('/api/service/trading/positions', paperOpen($overrides), paperToken())
        ->assertCreated()
        ->json('id');
}

it('opening needs a valid service token', function () {
    $this->postJson('/api/service/trading/positions', paperOpen())->assertUnauthorized();
    $this->postJson('/api/service/trading/positions', paperOpen(), ['X-Service-Token' => 'wrong'])->assertUnauthorized();
    $this->getJson('/api/service/trading/state')->assertUnauthorized();
    $this->patchJson('/api/service/trading/positions/1', ['stop_price' => '99'])->assertUnauthorized();
    $this->postJson('/api/service/trading/equity', ['equity' => '10000'])->assertUnauthorized();
    $this->postJson('/api/service/trading/halt', ['until' => now()->addHour()->toIso8601String(), 'reason' => 'x'])->assertUnauthorized();
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1]])->assertUnauthorized();

    expect(PaperPosition::count())->toBe(0);
});

it('opening rejects an unknown pair', function () {
    $this->postJson('/api/service/trading/positions', paperOpen(['pair' => 'DOGE/EUR']), paperToken())
        ->assertUnprocessable()->assertJsonValidationErrors('pair');
    $this->postJson('/api/service/trading/positions', paperOpen(['pair' => 'XBTEUR']), paperToken())
        ->assertJsonValidationErrors('pair');
});

it('opening rejects a missing stop', function () {
    $payload = paperOpen();
    unset($payload['stop_price']);

    $this->postJson('/api/service/trading/positions', $payload, paperToken())->assertJsonValidationErrors('stop_price');
    $this->postJson('/api/service/trading/positions', paperOpen(['stop_price' => null]), paperToken())->assertJsonValidationErrors('stop_price');
});

it('opening rejects a stop on the wrong side', function () {
    // long: the stop must be below the entry
    $this->postJson('/api/service/trading/positions', paperOpen(['stop_price' => '101']), paperToken())->assertJsonValidationErrors('stop_price');
    $this->postJson('/api/service/trading/positions', paperOpen(['stop_price' => '100']), paperToken())->assertJsonValidationErrors('stop_price');
    // short: the stop must be above the entry
    $this->postJson('/api/service/trading/positions', paperOpen(['side' => 'short', 'stop_price' => '98']), paperToken())->assertJsonValidationErrors('stop_price');
    // a target on the wrong side is an instant close, so it is rejected too
    $this->postJson('/api/service/trading/positions', paperOpen(['target_price' => '99']), paperToken())->assertJsonValidationErrors('target_price');
    $this->postJson('/api/service/trading/positions', paperOpen(['side' => 'short', 'stop_price' => '102', 'target_price' => '101']), paperToken())->assertJsonValidationErrors('target_price');

    expect(PaperPosition::count())->toBe(0);
});

it('opening rejects size <= 0', function () {
    $this->postJson('/api/service/trading/positions', paperOpen(['size' => '0']), paperToken())->assertJsonValidationErrors('size');
    $this->postJson('/api/service/trading/positions', paperOpen(['size' => '-1']), paperToken())->assertJsonValidationErrors('size');
    $this->postJson('/api/service/trading/positions', paperOpen(['size' => 'abc']), paperToken())->assertJsonValidationErrors('size');
    $this->postJson('/api/service/trading/positions', paperOpen(['side' => 'flat']), paperToken())->assertJsonValidationErrors('side');
    $this->postJson('/api/service/trading/positions', paperOpen(['fee' => '-0.1']), paperToken())->assertJsonValidationErrors('fee');
    $this->postJson('/api/service/trading/positions', paperOpen(['reason' => '']), paperToken())->assertJsonValidationErrors('reason');
});

it('rejects sizes and prices that would round to zero', function () {
    // The columns keep 8 decimals: 0.000000001 passes "> 0" but would be stored as 0.
    foreach (['size', 'entry_price', 'stop_price'] as $field) {
        $this->postJson('/api/service/trading/positions', paperOpen([$field => '0.000000001']), paperToken())->assertJsonValidationErrors($field);
    }
    expect(PaperPosition::count())->toBe(0);

    $id = openPaperPosition(['size' => '0.00000001']);
    $this->patchJson("/api/service/trading/positions/{$id}", ['exit_price' => '0.000000001', 'fee' => '0', 'reason' => 'x'], paperToken())->assertJsonValidationErrors('exit_price');
    $this->patchJson("/api/service/trading/positions/{$id}", ['stop_price' => '0.000000001'], paperToken())->assertJsonValidationErrors('stop_price');
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 0.000000001]], paperToken())->assertJsonValidationErrors('marks.BTC/EUR');

    expect(PaperPosition::findOrFail($id)->status)->toBe('open');
});

it('opening charges the open fee to cash', function () {
    $id = openPaperPosition();

    $position = PaperPosition::findOrFail($id);
    expect(PaperAccount::sole()->cash)->toBe('9999.50')
        ->and($position->status)->toBe('open')
        ->and($position->fees)->toBe('0.5000')
        ->and($position->size)->toBe('2.00000000')
        ->and($position->entry_price)->toBe('100.00000000')
        ->and($position->stop_price)->toBe('98.00000000')
        ->and($position->agent)->toBe('entry')
        ->and($position->open_reason)->toBe('EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR');
});

it('accepts float input without losing precision to scientific notation', function () {
    $id = openPaperPosition(['size' => 0.00004, 'entry_price' => 43210.12345678, 'stop_price' => 43100.5, 'fee' => 0.00432]);

    $position = PaperPosition::findOrFail($id);
    expect($position->size)->toBe('0.00004000')
        ->and($position->entry_price)->toBe('43210.12345678')
        ->and($position->fees)->toBe('0.0044'); // fees round up, never in the account's favour
});

it('closing a long books gross minus both fees', function () {
    $id = openPaperPosition(['size' => '2', 'entry_price' => '100', 'stop_price' => '98', 'fee' => '0.5']);

    $this->patchJson("/api/service/trading/positions/{$id}", ['exit_price' => '110', 'fee' => '0.55', 'reason' => 'doel +2R', 'agent' => 'exit'], paperToken())
        ->assertOk()
        ->assertJsonPath('data.status', 'closed')
        ->assertJsonPath('data.pnl', '18.9500');

    $position = PaperPosition::findOrFail($id);
    expect($position->pnl)->toBe('18.9500')
        ->and($position->fees)->toBe('1.0500')
        ->and($position->exit_price)->toBe('110.00000000')
        ->and($position->close_reason)->toBe('doel +2R')
        ->and($position->closed_at)->not->toBeNull()
        ->and(PaperAccount::sole()->cash)->toBe('10018.95'); // 9999.50 + 19.45
});

it('closing a short books the mirror', function () {
    $win = openPaperPosition(['side' => 'short', 'size' => '2', 'entry_price' => '110', 'stop_price' => '112', 'fee' => '0.55']);
    $this->patchJson("/api/service/trading/positions/{$win}", ['exit_price' => '100', 'fee' => '0.5', 'reason' => 'doel'], paperToken())->assertOk();

    expect(PaperPosition::findOrFail($win)->pnl)->toBe('18.9500')
        ->and(PaperAccount::sole()->cash)->toBe('10018.95'); // 10000 - 0.55 + (20 - 0.5)

    $loss = openPaperPosition(['side' => 'short', 'size' => '1', 'entry_price' => '100', 'stop_price' => '105', 'fee' => '0.25']);
    $this->patchJson("/api/service/trading/positions/{$loss}", ['exit_price' => '105', 'fee' => '0.27', 'reason' => 'stop geraakt', 'agent' => 'risk'], paperToken())->assertOk();

    expect(PaperPosition::findOrFail($loss)->pnl)->toBe('-5.5200')
        ->and(PaperAccount::sole()->cash)->toBe('10013.43'); // 10018.95 - 0.25 + (-5 - 0.27)
});

it('closing a closed position returns 409', function () {
    $id = openPaperPosition();
    $close = ['exit_price' => '99', 'fee' => '0.5', 'reason' => 'stop'];

    $this->patchJson("/api/service/trading/positions/{$id}", $close, paperToken())->assertOk();
    $cash = PaperAccount::sole()->cash;

    $this->patchJson("/api/service/trading/positions/{$id}", $close, paperToken())->assertStatus(409);
    $this->patchJson("/api/service/trading/positions/{$id}", ['stop_price' => '99'], paperToken())->assertStatus(409);
    $this->patchJson('/api/service/trading/positions/999', $close, paperToken())->assertNotFound();

    expect(PaperAccount::sole()->cash)->toBe($cash)
        ->and(AgentEvent::where('type', 'trading.closed')->count())->toBe(1);
});

it('moves a stop only towards the price', function () {
    $long = openPaperPosition(['entry_price' => '100', 'stop_price' => '98']);
    $short = openPaperPosition(['side' => 'short', 'entry_price' => '100', 'stop_price' => '102']);

    $this->patchJson("/api/service/trading/positions/{$long}", ['stop_price' => '100', 'reason' => 'break-even na +1R'], paperToken())
        ->assertOk()->assertJsonPath('data.stop_price', '100.00000000');
    $this->patchJson("/api/service/trading/positions/{$long}", ['stop_price' => '97'], paperToken())->assertJsonValidationErrors('stop_price');
    $this->patchJson("/api/service/trading/positions/{$short}", ['stop_price' => '100'], paperToken())->assertOk();
    $this->patchJson("/api/service/trading/positions/{$short}", ['stop_price' => '103'], paperToken())->assertJsonValidationErrors('stop_price');
    $this->patchJson("/api/service/trading/positions/{$short}", ['stop_price' => '100', 'exit_price' => '99', 'fee' => '0', 'reason' => 'x'], paperToken())->assertUnprocessable();
    $this->patchJson("/api/service/trading/positions/{$short}", ['exit_price' => '99'], paperToken())->assertJsonValidationErrors(['fee', 'reason']);
    $this->patchJson("/api/service/trading/positions/{$short}", [], paperToken())->assertUnprocessable();

    expect(PaperPosition::findOrFail($long)->stop_price)->toBe('100.00000000')
        ->and(PaperPosition::findOrFail($short)->stop_price)->toBe('100.00000000');
});

it('halted account rejects entries with 422 until halted_until', function () {
    $id = openPaperPosition();

    $this->postJson('/api/service/trading/halt', ['until' => now()->addHours(2)->toIso8601String(), 'reason' => '3% dagverlies bereikt'], paperToken())
        ->assertOk();

    $this->postJson('/api/service/trading/positions', paperOpen(), paperToken())->assertUnprocessable();
    // exits and stops still run while halted
    $this->patchJson("/api/service/trading/positions/{$id}", ['stop_price' => '99'], paperToken())->assertOk();
    $this->patchJson("/api/service/trading/positions/{$id}", ['exit_price' => '99', 'fee' => '0.5', 'reason' => 'stop'], paperToken())->assertOk();

    $this->travel(3)->hours();

    $this->postJson('/api/service/trading/positions', paperOpen(), paperToken())->assertCreated();
    expect(PaperPosition::count())->toBe(2);
});

it('halt keeps the instant of a time with an Amsterdam offset', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 20:00:00', 'UTC'));

    $this->postJson('/api/service/trading/halt', ['until' => '2026-12-23T00:00:00+01:00', 'reason' => '3% dagverlies'], paperToken())->assertOk();

    expect(PaperAccount::sole()->halted_until->toJSON())->toBe('2026-12-22T23:00:00.000000Z');
});

it('a stop move with an empty exit price is not a close', function () {
    $id = openPaperPosition();

    $this->patchJson("/api/service/trading/positions/{$id}", ['stop_price' => '99', 'exit_price' => null], paperToken())->assertStatus(422);
    expect(PaperPosition::findOrFail($id)->status)->toBe('open');
});

it('an empty news or risk block in the snapshot counts as missing', function () {
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1], 'news' => [], 'risk' => []], paperToken())->assertOk();

    expect(Cache::get(Ledger::SNAPSHOT_KEY))->toMatchArray(['news' => null, 'risk' => null]);
});

it('halt needs a future time and a reason', function () {
    $this->postJson('/api/service/trading/halt', ['until' => now()->subHour()->toIso8601String(), 'reason' => 'x'], paperToken())->assertJsonValidationErrors('until');
    $this->postJson('/api/service/trading/halt', ['until' => now()->addHour()->toIso8601String()], paperToken())->assertJsonValidationErrors('reason');
});

it('state returns the account and only open positions', function () {
    $closed = openPaperPosition();
    $this->patchJson("/api/service/trading/positions/{$closed}", ['exit_price' => '99', 'fee' => '0.5', 'reason' => 'stop'], paperToken());
    $open = openPaperPosition(['pair' => 'ETH/EUR', 'agent' => 'scalper', 'target_price' => '101']);

    $this->getJson('/api/service/trading/state', paperToken())
        ->assertOk()
        ->assertJsonPath('account.currency', 'EUR')
        ->assertJsonPath('account.starting_equity', '10000.00')
        ->assertJsonPath('account.cash', PaperAccount::sole()->cash)
        ->assertJsonPath('account.day_start_equity', '10000.00')
        ->assertJsonPath('account.halted', false)
        ->assertJsonPath('account.halted_until', null)
        ->assertJsonCount(1, 'positions_open')
        ->assertJsonPath('positions_open.0.id', $open)
        ->assertJsonPath('positions_open.0.pair', 'ETH/EUR')
        ->assertJsonPath('positions_open.0.agent', 'scalper')
        ->assertJsonPath('positions_open.0.target_price', '101.00000000')
        ->assertJsonStructure(['account' => ['id', 'reset_at'], 'positions_open' => [['size', 'entry_price', 'stop_price', 'fees', 'open_reason', 'opened_at']]]);
});

it('records an equity point', function () {
    $this->postJson('/api/service/trading/equity', ['equity' => 10012.345], paperToken())->assertCreated();
    $this->postJson('/api/service/trading/equity', ['equity' => -1], paperToken())->assertJsonValidationErrors('equity');

    expect(PaperEquityPoint::sole()->equity)->toBe('10012.35')
        ->and(PaperEquityPoint::sole()->at)->not->toBeNull();
});

it('day start equity is the last point before Amsterdam midnight', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 22:50:00', 'UTC')); // 23:50 in Amsterdam
    $this->postJson('/api/service/trading/equity', ['equity' => '9900'], paperToken());
    $this->travelTo(CarbonImmutable::parse('2026-12-22 23:05:00', 'UTC')); // 00:05 the next day
    $this->postJson('/api/service/trading/equity', ['equity' => '9950'], paperToken());
    $this->postJson('/api/service/trading/equity', ['equity' => '9990'], paperToken());

    $this->getJson('/api/service/trading/state', paperToken())->assertJsonPath('account.day_start_equity', '9900.00');
});

it('snapshot is cached', function () {
    $this->postJson('/api/service/trading/snapshot', [
        'marks' => ['BTC/EUR' => 43210.5, 'ETH/EUR' => '2300.25'],
        'news' => ['state' => 'quiet', 'since' => now()->subHour()->toIso8601String(), 'headlines' => [
            ['title' => 'Bitcoin stabiel', 'url' => 'https://www.coindesk.com/a', 'at' => now()->toIso8601String()],
        ]],
        'risk' => ['daily_loss_used' => 0.012, 'exposure' => 0.21],
    ], paperToken())->assertOk();

    $snapshot = Cache::get(Ledger::SNAPSHOT_KEY);
    expect($snapshot['marks'])->toBe(['BTC/EUR' => '43210.50000000', 'ETH/EUR' => '2300.25000000'])
        ->and($snapshot['news']['state'])->toBe('quiet')
        ->and($snapshot['news']['headlines'][0]['title'])->toBe('Bitcoin stabiel')
        ->and($snapshot['risk'])->toBe(['daily_loss_used' => 0.012, 'exposure' => 0.21]);

    $this->travel(11)->minutes();
    expect(Cache::get(Ledger::SNAPSHOT_KEY))->toBeNull();
});

it('snapshot rejects unknown pairs and unsafe headline links', function () {
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['DOGE/EUR' => 1]], paperToken())->assertJsonValidationErrors('marks');
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 0]], paperToken())->assertUnprocessable();
    $this->postJson('/api/service/trading/snapshot', [
        'marks' => ['BTC/EUR' => 1],
        'news' => ['state' => 'quiet', 'since' => null, 'headlines' => [['title' => 'x', 'url' => 'javascript:alert(1)', 'at' => null]]],
    ], paperToken())->assertJsonValidationErrors('news.headlines.0.url');
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1], 'news' => ['state' => 'panic']], paperToken())
        ->assertJsonValidationErrors('news.state');

    expect(Cache::get(Ledger::SNAPSHOT_KEY))->toBeNull();
});

it('a news state change in the snapshot is logged once', function () {
    $snapshot = fn (string $state, string $headline) => [
        'marks' => ['BTC/EUR' => 1],
        'news' => ['state' => $state, 'since' => now()->toIso8601String(), 'headlines' => [['title' => $headline, 'url' => null, 'at' => null]]],
    ];

    $this->postJson('/api/service/trading/snapshot', $snapshot('quiet', 'rustig'), paperToken());
    $this->postJson('/api/service/trading/snapshot', $snapshot('loud', 'Exchange hack'), paperToken());
    $this->postJson('/api/service/trading/snapshot', $snapshot('loud', 'Exchange hack'), paperToken());
    $this->postJson('/api/service/trading/snapshot', $snapshot('quiet', 'rustig'), paperToken());

    expect(AgentEvent::where('agent', 'news')->orderBy('id')->pluck('type')->all())->toBe(['trading.news_loud', 'trading.news_quiet'])
        ->and(AgentEvent::where('type', 'trading.news_loud')->sole()->payload['headline'])->toBe('Exchange hack');
});

it('logs the reason the engine gives, not an unrelated headline', function () {
    $news = ['since' => now()->toIso8601String(), 'headlines' => [['title' => 'Banks go post-quantum', 'url' => null, 'at' => null]]];
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1], 'news' => ['state' => 'quiet'] + $news], paperToken())->assertOk();
    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1], 'news' => ['state' => 'loud', 'reason' => 'Koerssprong op BTC/EUR'] + $news], paperToken())->assertOk();

    $event = AgentEvent::where('type', 'trading.news_loud')->sole();
    expect($event->summary)->toContain('Koerssprong op BTC/EUR')->not->toContain('post-quantum')
        ->and($event->payload['reason'])->toBe('Koerssprong op BTC/EUR');

    $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 1], 'news' => ['state' => 'loud', 'reason' => str_repeat('x', 301)] + $news], paperToken())->assertStatus(422);
});

it('every write records an agent event', function () {
    $id = openPaperPosition(['agent' => 'entry']);
    $this->patchJson("/api/service/trading/positions/{$id}", ['stop_price' => '100', 'reason' => 'break-even'], paperToken());
    $this->patchJson("/api/service/trading/positions/{$id}", ['exit_price' => '103', 'fee' => '0.5', 'reason' => 'momentum stokt', 'agent' => 'exit'], paperToken());
    $this->postJson('/api/service/trading/halt', ['until' => now()->addHour()->toIso8601String(), 'reason' => '3% dagverlies'], paperToken());

    $events = AgentEvent::orderBy('id')->get();
    expect($events->pluck('type')->all())->toBe(['trading.opened', 'trading.stop_moved', 'trading.closed', 'trading.halted'])
        ->and($events->pluck('agent')->all())->toBe(['entry', 'risk', 'exit', 'risk'])
        ->and($events[0]->payload['position_id'])->toBe($id)
        ->and($events[2]->payload['pnl'])->toBe('5.0000') // 2 * (103 - 100) - 0.5 - 0.5
        ->and($events[0]->summary)->toContain('BTC/EUR');
});

it('equity is cash plus unrealised at the marks, falling back to the entry price', function () {
    openPaperPosition(['side' => 'long', 'size' => '2', 'entry_price' => '100', 'stop_price' => '98', 'fee' => '0.5']);
    openPaperPosition(['pair' => 'ETH/EUR', 'side' => 'short', 'size' => '1', 'entry_price' => '50', 'stop_price' => '55', 'fee' => '0.5']);
    $ledger = app(Ledger::class);

    // cash 9999.00; long +2*(105-100) = +10; short (50-48)*1 = +2
    expect($ledger->equity(['BTC/EUR' => '105', 'ETH/EUR' => '48']))->toBe('10011.00')
        ->and($ledger->equity([]))->toBe('9999.00')
        ->and($ledger->equity(['BTC/EUR' => 95]))->toBe('9989.00');
});

it('day start equity keeps a loss from before an outage over midnight', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 20:00:00', 'UTC'));
    $this->postJson('/api/service/trading/equity', ['equity' => '10000'], paperToken());
    // The engine was down over midnight; its first point of the new day already has the loss in it.
    $this->travelTo(CarbonImmutable::parse('2026-12-23 07:00:00', 'UTC'));
    $this->postJson('/api/service/trading/equity', ['equity' => '9710'], paperToken());

    $this->getJson('/api/service/trading/state', paperToken())->assertJsonPath('account.day_start_equity', '10000.00');
});

it('day start equity is the first point of today when there is none before midnight', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-23 07:00:00', 'UTC'));
    $this->postJson('/api/service/trading/equity', ['equity' => '9950'], paperToken());
    $this->postJson('/api/service/trading/equity', ['equity' => '9990'], paperToken());

    $this->getJson('/api/service/trading/state', paperToken())->assertJsonPath('account.day_start_equity', '9950.00');
});

it('snapshot keeps the time of the oldest quote, never in the future', function () {
    $this->freezeSecond();
    $post = fn (array $extra) => $this->postJson('/api/service/trading/snapshot', ['marks' => ['BTC/EUR' => 100]] + $extra, paperToken());

    $post(['marks_at' => now()->subMinutes(4)->setTimezone('Europe/Amsterdam')->toIso8601String()])->assertOk();
    expect(app(Ledger::class)->marksAt()->equalTo(now()->subMinutes(4)))->toBeTrue();

    $post([])->assertOk(); // without the field: the time of receipt
    expect(app(Ledger::class)->marksAt()->equalTo(now()))->toBeTrue();

    $post(['marks_at' => now()->addHour()->toIso8601String()])->assertOk(); // a clock that runs ahead
    expect(app(Ledger::class)->marksAt()->equalTo(now()))->toBeTrue();

    $post(['marks_at' => 'gisteren of zo'])->assertJsonValidationErrors('marks_at');
});

it('ignores a halt from a tick that started before a reset', function () {
    $halt = fn (array $extra) => $this->postJson('/api/service/trading/halt',
        ['until' => now()->addHours(5)->toIso8601String(), 'reason' => '3% dagverlies'] + $extra, paperToken())->assertOk();

    // The engine read the state before the first reset ever: reset_at was null.
    $before = $this->getJson('/api/service/trading/state', paperToken())->json('account.reset_at');
    expect($before)->toBeNull();
    app(Ledger::class)->reset();

    $halt(['reset_at' => $before])->assertJsonPath('data.ignored', true)->assertJsonPath('data.halted_until', null);
    $halt(['reset_at' => now()->subHour()->toIso8601String()])->assertJsonPath('data.ignored', true);
    expect(PaperAccount::sole()->isHalted())->toBeFalse()
        ->and(AgentEvent::where('type', 'trading.halted')->count())->toBe(0);

    // The same reset as the account: a real halt.
    $current = $this->getJson('/api/service/trading/state', paperToken())->json('account.reset_at');
    $halt(['reset_at' => $current])->assertJsonPath('data.ignored', false);
    expect(PaperAccount::sole()->isHalted())->toBeTrue();
});

it('a halt without reset_at always counts', function () {
    app(Ledger::class)->reset();

    $this->postJson('/api/service/trading/halt', ['until' => now()->addHour()->toIso8601String(), 'reason' => 'x'], paperToken())->assertOk();

    expect(PaperAccount::sole()->isHalted())->toBeTrue();
});

it('every ledger write locks the account before it touches anything else', function () {
    $ledger = app(Ledger::class);
    $open = fn () => $ledger->open(['fee' => '0'] + paperOpen());
    [$moved, $closed] = [$open(), $open()];

    $writes = [
        'open' => $open,
        'moveStop' => fn () => $ledger->moveStop($moved, '99'),
        'close' => fn () => $ledger->close($closed, '101', '0', 'doel'),
        'halt' => fn () => $ledger->halt(now()->addHour(), 'x'),
        'reset' => fn () => $ledger->reset(),
    ];
    foreach ($writes as $name => $write) {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $write();
        DB::disableQueryLog();
        // MySQL takes its snapshot at the first plain read, so nothing may be read before the lock.
        expect(DB::getQueryLog()[0]['query'])->toBe('select * from "paper_accounts" order by "id" asc limit 1', $name);
    }
});

it('ledger writes are retried up to 3 times on a deadlock', function () {
    $ledger = app(Ledger::class);
    $ledger->account();
    $db = DB::partialMock();
    $db->shouldReceive('transaction')->times(5)
        ->withArgs(fn ($callback, $attempts = 1) => $attempts === 3)
        ->andReturnUsing(fn ($callback) => $callback());

    $first = $ledger->open(paperOpen());
    $ledger->moveStop($first, '99');
    $ledger->close($first, '101', '0', 'doel');
    $ledger->halt(now()->addHour(), 'x');
    $ledger->reset();
});

it('NOT NULL times are datetime columns, so MySQL never adds ON UPDATE', function () {
    config(['database.default' => 'mysql']);
    try {
        $sql = collect(['create_paper_positions_table' => 'opened_at', 'create_paper_equity_points_table' => 'at'])
            ->map(function (string $column, string $name) {
                $migration = require glob(database_path("migrations/*_{$name}.php"))[0];
                $create = DB::connection('mysql')->pretend(fn () => $migration->up())[0]['query'];

                return preg_match("/`{$column}` (\w+)/", $create, $m) ? $m[1] : null;
            });
    } finally {
        config(['database.default' => 'sqlite']);
    }

    expect($sql->values()->all())->toBe(['datetime', 'datetime']);
});
