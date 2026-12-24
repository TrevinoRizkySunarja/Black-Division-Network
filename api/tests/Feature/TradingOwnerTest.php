<?php

use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\PaperAccount;
use App\Models\PaperEquityPoint;
use App\Models\PaperPosition;
use App\Models\User;
use App\Services\Trading\Ledger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;

function deskUser(string $role): User
{
    return User::factory()->create(['role' => $role]);
}

function deskAgents(): void
{
    $department = Department::create(['key' => 'trading', 'name' => 'Trading (papier)', 'mission' => 'Oefenen met nepgeld.', 'sort' => 8]);
    foreach (['entry' => 'Entry', 'scalper' => 'Scalper', 'hedge' => 'Hedge', 'risk' => 'Risk', 'exit' => 'Exit', 'news' => 'News'] as $i => $name) {
        Agent::create([
            'department_id' => $department->id, 'key' => "trading.{$i}", 'name' => $name, 'job' => 'Doet één ding.',
            'trigger' => 'elke minuut', 'tools' => [], 'status' => 'running', 'workflow' => '## Doel',
            'enabled' => $i !== 'scalper', 'locked' => in_array($i, ['risk', 'news'], true),
        ]);
    }
}

/** Opens a paper position through the ledger, as the engine would. */
function deskOpen(array $overrides = []): PaperPosition
{
    return app(Ledger::class)->open(array_merge([
        'agent' => 'entry', 'pair' => 'BTC/EUR', 'side' => 'long', 'size' => '2', 'entry_price' => '100',
        'stop_price' => '98', 'fee' => '0.5', 'reason' => 'EMA20 kruist boven EMA50, RSI 58',
    ], $overrides));
}

function deskSnapshot(array $marks): void
{
    app(Ledger::class)->storeSnapshot([
        'marks' => $marks,
        'news' => ['state' => 'quiet', 'since' => '2026-12-22T08:00:00Z', 'headlines' => [
            ['title' => 'Bitcoin rustig', 'url' => 'https://www.coindesk.com/x', 'at' => '2026-12-22T09:00:00Z'],
        ]],
        'risk' => ['daily_loss_used' => 0.012, 'exposure' => 0.21],
    ]);
}

it('trading shows account, open positions with unrealised pnl from snapshot marks, disclaimer', function () {
    deskAgents();
    deskOpen(); // long 2 @ 100, fee 0.5
    deskOpen(['pair' => 'ETH/EUR', 'side' => 'short', 'size' => '1', 'entry_price' => '50', 'stop_price' => '55', 'agent' => 'hedge']);
    deskSnapshot(['BTC/EUR' => 105, 'ETH/EUR' => 52]);
    $this->actingAs(deskUser('viewer'), 'sanctum');

    // cash 9999.00; unrealised +10.00 (long) and -2.00 (short)
    $this->getJson('/api/trading')
        ->assertOk()
        ->assertJsonPath('account.currency', 'EUR')
        ->assertJsonPath('account.starting_equity', '10000.00')
        ->assertJsonPath('account.cash', '9999.00')
        ->assertJsonPath('account.equity', '10007.00')
        ->assertJsonPath('account.pnl_total', '7.00')
        ->assertJsonPath('account.pnl_today', '7.00')
        ->assertJsonPath('account.halted_until', null)
        ->assertJsonCount(2, 'positions_open')
        ->assertJsonPath('positions_open.0.pair', 'BTC/EUR')
        ->assertJsonPath('positions_open.0.agent', 'entry')
        ->assertJsonPath('positions_open.0.mark_price', '105.00000000')
        ->assertJsonPath('positions_open.0.unrealised_pnl', '10.00')
        ->assertJsonPath('positions_open.0.fees', '0.50')
        ->assertJsonPath('positions_open.0.open_reason', 'EMA20 kruist boven EMA50, RSI 58')
        ->assertJsonPath('positions_open.1.side', 'short')
        ->assertJsonPath('positions_open.1.unrealised_pnl', '-2.00')
        ->assertJsonPath('positions_closed', [])
        ->assertJsonPath('news.state', 'quiet')
        ->assertJsonPath('news.headlines.0.title', 'Bitcoin rustig')
        ->assertJsonPath('risk', ['daily_loss_used' => 0.012, 'daily_loss_limit' => 0.03, 'exposure' => 0.21, 'exposure_cap' => 0.5])
        ->assertJsonCount(6, 'agents')
        ->assertJsonPath('agents.0', ['key' => 'trading.entry', 'name' => 'Entry', 'enabled' => true, 'locked' => false])
        ->assertJsonPath('agents.1.enabled', false)
        ->assertJsonPath('agents.3.locked', true)
        ->assertJsonPath('disclaimer', 'Papier, geen echt geld, geen advies')
        ->assertJsonStructure([
            'account' => ['currency', 'starting_equity', 'cash', 'equity', 'pnl_today', 'pnl_total', 'halted_until'],
            'positions_open' => [['id', 'pair', 'side', 'agent', 'size', 'entry_price', 'stop_price', 'target_price',
                'mark_price', 'unrealised_pnl', 'fees', 'open_reason', 'opened_at']],
            'positions_closed', 'equity_curve', 'news' => ['state', 'since', 'headlines' => [['title', 'url', 'at']]],
            'risk', 'agents', 'disclaimer',
        ]);
});

it('trading falls back to entry price without snapshot', function () {
    deskOpen();
    $this->actingAs(deskUser('viewer'), 'sanctum');

    $this->getJson('/api/trading')
        ->assertOk()
        ->assertJsonPath('positions_open.0.mark_price', '100.00000000')
        ->assertJsonPath('positions_open.0.unrealised_pnl', '0.00')
        ->assertJsonPath('account.equity', '9999.50')
        ->assertJsonPath('news', null)
        ->assertJsonPath('risk', null)
        ->assertJsonPath('agents', [])
        ->assertJsonPath('disclaimer', 'Papier, geen echt geld, geen advies');
});

it('trading needs a login', function () {
    $this->getJson('/api/trading')->assertUnauthorized();
    $this->postJson('/api/trading/reset')->assertUnauthorized();
});

it('trading lists closed positions with pnl and the equity curve', function () {
    $position = deskOpen();
    app(Ledger::class)->close($position, '110', '0.55', 'doel +2R', 'exit');
    PaperEquityPoint::create(['account_id' => PaperAccount::sole()->id, 'at' => now()->subDays(8), 'equity' => '9000']);
    PaperEquityPoint::create(['account_id' => PaperAccount::sole()->id, 'at' => now()->subMinutes(10), 'equity' => '10010']);
    PaperEquityPoint::create(['account_id' => PaperAccount::sole()->id, 'at' => now()->subMinutes(5), 'equity' => '10018.95']);
    $this->actingAs(deskUser('viewer'), 'sanctum');

    $this->getJson('/api/trading')
        ->assertOk()
        ->assertJsonCount(1, 'positions_closed')
        ->assertJsonPath('positions_closed.0.exit_price', '110.00000000')
        ->assertJsonPath('positions_closed.0.pnl', '18.95')
        ->assertJsonPath('positions_closed.0.fees', '1.05')
        ->assertJsonPath('positions_closed.0.close_reason', 'doel +2R')
        ->assertJsonStructure(['positions_closed' => [['id', 'pair', 'side', 'agent', 'size', 'entry_price', 'open_reason', 'opened_at', 'closed_at']]])
        ->assertJsonCount(2, 'equity_curve') // the 8-day-old point is outside the 7 days
        ->assertJsonPath('equity_curve.0.equity', '10010.00')
        ->assertJsonPath('equity_curve.1.equity', '10018.95')
        ->assertJsonPath('account.cash', '10018.95');
});

it('pnl today counts from the last equity point before Amsterdam midnight', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 22:50:00', 'UTC')); // 23:50 in Amsterdam
    $account = app(Ledger::class)->account();
    PaperEquityPoint::create(['account_id' => $account->id, 'at' => now(), 'equity' => '9900']);
    $this->travelTo(CarbonImmutable::parse('2026-12-23 08:00:00', 'UTC'));
    PaperEquityPoint::create(['account_id' => $account->id, 'at' => CarbonImmutable::parse('2026-12-22 23:05:00', 'UTC'), 'equity' => '9990']);
    $this->actingAs(deskUser('viewer'), 'sanctum');

    // equity is 10000.00 (no positions): today +100.00 from 9900, total 0.00
    $this->getJson('/api/trading')->assertJsonPath('account.pnl_today', '100.00')->assertJsonPath('account.pnl_total', '0.00');
});

it('shows halted_until only while the halt runs', function () {
    app(Ledger::class)->halt(now()->addHours(2), '3% dagverlies');
    $this->actingAs(deskUser('viewer'), 'sanctum');

    expect($this->getJson('/api/trading')->json('account.halted_until'))->not->toBeNull();

    $this->travel(3)->hours();
    $this->getJson('/api/trading')->assertJsonPath('account.halted_until', null);
});

it('reset closes everything and restores 10000.00', function () {
    deskAgents();
    $btc = deskOpen();
    $eth = deskOpen(['pair' => 'ETH/EUR', 'size' => '1', 'entry_price' => '50', 'stop_price' => '45']);
    $old = deskOpen();
    app(Ledger::class)->close($old, '90', '0.45', 'stop geraakt', 'risk');
    deskSnapshot(['BTC/EUR' => 104]); // no ETH mark: ETH closes at its entry price
    app(Ledger::class)->halt(now()->addHours(5), '3% dagverlies');
    PaperEquityPoint::create(['account_id' => PaperAccount::sole()->id, 'at' => now()->subMinutes(5), 'equity' => '9970']);
    $this->travel(1)->minutes();
    $this->actingAs(deskUser('director'), 'sanctum');

    $this->postJson('/api/trading/reset')
        ->assertOk()
        ->assertJsonPath('account.cash', '10000.00')
        ->assertJsonPath('account.equity', '10000.00')
        ->assertJsonPath('account.pnl_total', '0.00')
        ->assertJsonPath('account.pnl_today', '0.00')
        ->assertJsonPath('account.halted_until', null)
        ->assertJsonPath('positions_open', [])
        ->assertJsonPath('positions_closed', []) // the log counts from reset_at
        ->assertJsonPath('equity_curve', [])
        ->assertJsonPath('disclaimer', 'Papier, geen echt geld, geen advies');

    $account = PaperAccount::sole();
    expect($account->cash)->toBe('10000.00')
        ->and($account->starting_equity)->toBe('10000.00')
        ->and($account->reset_at)->not->toBeNull()
        ->and($account->halted_until)->toBeNull()
        ->and($btc->fresh()->status)->toBe('closed')
        ->and($btc->fresh()->close_reason)->toBe('reset')
        ->and($btc->fresh()->exit_price)->toBe('104.00000000')
        ->and($btc->fresh()->fees)->toBe('0.5000') // no close fee on a reset
        ->and($eth->fresh()->exit_price)->toBe('50.00000000')
        ->and(PaperPosition::count())->toBe(3) // nothing is deleted
        ->and(PaperEquityPoint::count())->toBe(1);

    $event = AgentEvent::where('type', 'trading.reset')->sole();
    expect($event->agent)->toBe('owner')
        ->and($event->payload['closed_position_ids'])->toBe([$btc->id, $eth->id]);

    // trading continues after a reset
    deskOpen();
    expect(PaperAccount::sole()->cash)->toBe('9999.50');
});

it('reset is forbidden for manager', function () {
    $position = deskOpen();

    $this->actingAs(deskUser('manager'), 'sanctum')->postJson('/api/trading/reset')->assertForbidden();
    $this->actingAs(deskUser('viewer'), 'sanctum')->postJson('/api/trading/reset')->assertForbidden();

    expect($position->fresh()->status)->toBe('open')
        ->and(AgentEvent::where('type', 'trading.reset')->count())->toBe(0);
});

it('reset is allowed for the owner and throttled to 3 per hour', function () {
    $this->actingAs(deskUser('owner'), 'sanctum');

    $this->postJson('/api/trading/reset')->assertOk();
    $this->postJson('/api/trading/reset')->assertOk();
    $this->postJson('/api/trading/reset')->assertOk();
    $this->postJson('/api/trading/reset')->assertTooManyRequests();
});

it('generating reports does not use up the resets of the hour, nor the other way round', function () {
    $this->actingAs(deskUser('owner'), 'sanctum');
    Http::fake(['*/v1/report' => Http::response(['markdown' => '# Rapport'])]);

    foreach (range(1, 3) as $i) {
        $this->postJson('/api/reports/generate')->assertSuccessful();
    }
    foreach (range(1, 3) as $i) {
        $this->postJson('/api/trading/reset')->assertOk();
    }
    foreach (range(1, 3) as $i) {
        $this->postJson('/api/reports/generate')->assertSuccessful();
    }
});

it('an equity point of a tick that was running during the reset does not become the day start', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 12:00:00', 'Europe/Amsterdam'));
    $this->actingAs(deskUser('owner'), 'sanctum')->postJson('/api/trading/reset')->assertOk();

    // The engine worked out 9,500 before the reset and posts it just after.
    $this->travel(1)->seconds();
    app(Ledger::class)->recordEquity('9500');

    // Not a 500 euro profit out of nothing; the 3% halt counts from the same number.
    $this->getJson('/api/trading')->assertOk()->assertJsonPath('account.pnl_today', '0.00');
    $this->getJson('/api/service/trading/state', ['X-Service-Token' => 'test-service-token'])->assertJsonPath('account.day_start_equity', '10000.00');
});

it('flags prices older than 10 minutes while positions are open', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 12:00:00', 'UTC'));
    $this->actingAs(deskUser('viewer'), 'sanctum');
    $flags = fn () => $this->getJson('/api/trading')->assertOk()->json();

    expect($flags())->toMatchArray(['marks_at' => null, 'marks_stale' => false]); // nothing open, nothing to price
    deskOpen();
    expect($flags())->toMatchArray(['marks_at' => null, 'marks_stale' => true]);

    deskSnapshot(['BTC/EUR' => 75]);
    expect($flags())->toMatchArray(['marks_at' => '2026-12-22T12:00:00.000000Z', 'marks_stale' => false]);

    $this->travel(11)->minutes();
    $stale = $flags();
    expect($stale)->toMatchArray(['marks_at' => '2026-12-22T12:00:00.000000Z', 'marks_stale' => true])
        ->and($stale['positions_open'][0]['mark_price'])->toBe('100.00000000');
});

it('flags a fresh snapshot with old quotes or without a price for an open pair', function () {
    deskOpen();
    $this->actingAs(deskUser('viewer'), 'sanctum');

    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 75], 'marks_at' => now()->subMinutes(12)->toIso8601String()]);
    $this->getJson('/api/trading')->assertJsonPath('marks_stale', true)->assertJsonPath('positions_open.0.mark_price', '75.00000000');

    app(Ledger::class)->storeSnapshot(['marks' => ['ETH/EUR' => 50]]);
    $this->getJson('/api/trading')->assertJsonPath('marks_stale', true);

    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 75]]);
    $this->getJson('/api/trading')->assertJsonPath('marks_stale', false);
});
