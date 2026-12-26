<?php

use App\Models\Action;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\PaperAccount;
use App\Models\PaperEquityPoint;
use App\Models\PaperPosition;
use App\Models\Report;
use App\Services\Reports\Sections\TradingSection;
use App\Services\Trading\Ledger;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;

function reportBody(): string
{
    test()->artisan('blackdivision:morning-report')->assertSuccessful();

    return Report::sole()->body;
}

function reportAgent(string $department, string $slug, array $attrs = []): Agent
{
    $names = ['trading' => 'Trading (papier)', 'customer' => 'Klant', 'sales' => 'Sales'];
    $dept = Department::firstOrCreate(['key' => $department], ['name' => $names[$department] ?? ucfirst($department), 'mission' => 'm', 'sort' => 1]);

    return Agent::create(array_merge([
        'department_id' => $dept->id, 'key' => "{$department}.{$slug}", 'name' => ucfirst($slug), 'job' => 'Doet één ding.',
        'trigger' => 't', 'tools' => [], 'status' => 'ready', 'workflow' => '## Doel', 'enabled' => true,
    ], $attrs));
}

function reportTrade(array $open, ?array $close = null): PaperPosition
{
    $ledger = app(Ledger::class);
    $position = $ledger->open(array_merge([
        'agent' => 'entry', 'pair' => 'BTC/EUR', 'side' => 'long', 'size' => '1', 'entry_price' => '100',
        'stop_price' => '90', 'fee' => '0.25', 'reason' => 'r',
    ], $open));

    return $close === null ? $position : $ledger->close($position, $close[0], $close[1], $close[2] ?? 'doel', $close[3] ?? null);
}

beforeEach(function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => "# Rapport\n- 3 chats"])]);
});

it('report has a Trading (papier) section with equity, pnl, trades per agent, fees, halts and the disclaimer line', function () {
    reportTrade(['agent' => 'entry'], ['110', '0.25']);           // +10 - 0.5 = +9.50
    reportTrade(['agent' => 'entry'], ['104', '0.25']);           // +4 - 0.5 = +3.50
    reportTrade(['agent' => 'scalper'], ['95', '0.25', 'stop', 'risk']); // -5 - 0.5 = -5.50
    reportTrade(['agent' => 'hedge', 'pair' => 'ETH/EUR', 'side' => 'short', 'stop_price' => '120']); // still open, fee 0.25
    app(Ledger::class)->halt(now()->addHours(3), '3% dagverlies');
    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 100, 'ETH/EUR' => 98],
        'news' => ['state' => 'loud', 'since' => now()->toIso8601String(), 'headlines' => [['title' => 'Exchange hack', 'url' => null, 'at' => null]]]]);

    $body = reportBody();

    // cash 10000 + 9.50 + 3.50 - 5.50 - 0.25 = 10007.25; the open short is +2.00 at the mark
    expect($body)->toStartWith("# Rapport\n- 3 chats\n\n## Trading (papier)")
        ->toContain('Equity: € 10.009,25')
        ->toContain('P&L 24 uur: € +9,25')
        ->toContain('P&L totaal: € +9,25')
        ->toContain('Entry 2 (2 winst, 0 verlies)')
        ->toContain('Scalper 1 (0 winst, 1 verlies)')
        ->toContain('Open posities: 1')
        ->toContain('Kosten (fees): € 1,75')
        ->toContain('Risk-stop (dagverlies): 1×')
        ->toContain('Nieuws luid: 1×')
        ->toEndWith('Papier, geen echt geld, geen advies');
});

it('appends the sections after the fallback body too', function () {
    Http::fake(fn () => throw new ConnectionException('down'));
    reportTrade([], ['105', '0.25']);

    $body = reportBody();

    expect($body)->toStartWith('# Rapport ')
        ->toContain('- Chats: 0')
        ->toContain("\n\n## Trading (papier)\n")
        ->toContain('Papier, geen echt geld, geen advies');
    expect(strpos($body, '## Trading (papier)'))->toBeGreaterThan(strpos($body, 'Wacht op goedkeuring'));
});

it('empty departments are omitted', function () {
    app(Ledger::class)->account(); // an account without any activity
    reportAgent('sales', 'opener');
    AgentEvent::record('archivist', 'archive.pruned', 'niets', ['conversations' => 0, 'contact_submissions' => 0, 'events' => 0, 'actions' => 0, 'equity_points' => 0]);

    expect(reportBody())->toBe("# Rapport\n- 3 chats");
});

it('leaves out trades and events older than 24 hours', function () {
    reportTrade([], ['110', '0.25']);
    AgentEvent::record('risk', 'trading.halted', 'oud', ['until' => now()->toJSON()]);
    $this->travel(2)->days();
    reportTrade(['agent' => 'scalper'], ['99', '0.25']);

    $body = reportBody();

    expect($body)->toContain('Scalper 1 (0 winst, 1 verlies)')
        ->not->toContain('Entry')
        ->toContain('Risk-stop (dagverlies): geen');
});

it('company section lists disabled agents and edited workflows', function () {
    reportAgent('trading', 'scalper', ['enabled' => false]);
    reportAgent('sales', 'opener', ['workflow_edited_at' => now()->subHours(2)]);
    reportAgent('sales', 'scorer', ['workflow_edited_at' => now()->subDays(3)]);
    reportAgent('customer', 'commander');
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['to' => 'x'], 'status' => 'pending']);
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['to' => 'y'], 'status' => 'pending']);
    Action::create(['type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['to' => 'z'], 'status' => 'done']);
    Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'api', 'payload' => ['title' => 't'], 'status' => 'pending']);

    $body = reportBody();

    expect($body)->toContain("\n\n## Bedrijf\n")
        ->toContain('Uitgeschakeld: Scalper (Trading (papier))')
        ->toContain('Workflow aangepast (24 uur): Opener')
        ->not->toContain('Scorer')
        ->toContain('Wacht op goedkeuring: Klant 2') // the done action and the "api" action do not count
        ->not->toContain('## Trading (papier)');
});

it('prune records an archive.pruned event with its counts', function () {
    $account = app(Ledger::class)->account();
    PaperEquityPoint::create(['account_id' => $account->id, 'at' => now()->subDays(91), 'equity' => '9000']);
    PaperEquityPoint::create(['account_id' => $account->id, 'at' => now()->subDays(1), 'equity' => '9500']);
    AgentEvent::record('t', 'x', 'old')->forceFill(['created_at' => now()->subDays(91)])->save();
    $archivist = reportAgent('backoffice', 'archivist', ['status' => 'running']);

    $this->artisan('blackdivision:prune')->assertSuccessful();

    $event = AgentEvent::where('type', 'archive.pruned')->sole();
    expect($event->agent)->toBe('archivist')
        ->and($event->payload)->toMatchArray(['conversations' => 0, 'contact_submissions' => 0, 'events' => 1, 'actions' => 0, 'equity_points' => 1])
        ->and(PaperEquityPoint::pluck('equity')->all())->toBe(['9500.00'])
        ->and($archivist->fresh()->last_run_at)->not->toBeNull();
});

it('archive section shows the prune counts of the last 24 hours', function () {
    AgentEvent::record('t', 'x', 'old')->forceFill(['created_at' => now()->subDays(91)])->save();
    AgentEvent::record('t', 'x', 'old2')->forceFill(['created_at' => now()->subDays(95)])->save();
    $this->artisan('blackdivision:prune')->assertSuccessful();

    $body = reportBody();

    expect($body)->toContain("\n\n## Archief\n")
        ->toContain('Opgeschoond (bewaartermijn): 0 gesprekken, 0 formulieren, 2 events, 0 acties, 0 opdrachten, 0 items van borden, 0 equity-punten');
});

it('trading section counts only trades since the last reset', function () {
    reportTrade([], ['110', '0.25']);
    $this->travel(1)->minutes();
    app(Ledger::class)->reset();
    $this->travel(1)->minutes();
    reportTrade(['agent' => 'scalper'], ['99', '0.25']);

    $body = reportBody();

    expect($body)->toContain('Scalper 1 (0 winst, 1 verlies)')
        ->not->toContain('Entry 1')
        ->toContain('P&L totaal: € -1,50');
    expect(PaperAccount::sole()->cash)->toBe('9998.50');
});

it('stale prices do not hide an open loss in the report', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 12:00:00', 'UTC')); // 13:00 in Amsterdam
    reportTrade(['size' => '10', 'fee' => '12.5']); // cash 9987.50
    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 75]]); // -250
    app(Ledger::class)->recordEquity('9737.50');
    $this->travel(30)->minutes();

    expect(reportBody())->toContain('Equity: € 9.737,50')
        ->toContain('P&L totaal: € -262,50')
        ->toContain('Geen actuele koers sinds 13:00')
        ->not->toContain('9.987,50')
        ->toEndWith('Papier, geen echt geld, geen advies');
});

it('stale prices from another day show the date too', function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-22 12:00:00', 'UTC'));
    reportTrade([]);
    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 75]]);
    app(Ledger::class)->recordEquity('9974.75');
    $this->travelTo(CarbonImmutable::parse('2026-12-23 06:00:00', 'UTC'));

    expect(reportBody())->toContain('Geen actuele koers sinds 22-12 13:00');
});

it('without any price or equity point the report does not guess the equity', function () {
    reportTrade([]);

    expect(reportBody())->toContain('Equity: onbekend')->toContain('Nog geen koers ontvangen')->not->toContain('P&L');
});

it('fresh prices give no stale line', function () {
    reportTrade([]);
    app(Ledger::class)->storeSnapshot(['marks' => ['BTC/EUR' => 75]]);

    expect(reportBody())->toContain('Equity: € 9.974,75')->not->toContain('koers');
});

it('one failing section does not stop the report', function () {
    Exceptions::fake();
    reportAgent('sales', 'opener', ['enabled' => false]);
    $this->mock(TradingSection::class, function ($mock) {
        $mock->shouldReceive('title')->andReturn('Trading (papier)');
        $mock->shouldReceive('lines')->andThrow(new RuntimeException('kapot'));
    });

    expect(reportBody())->toStartWith("# Rapport\n- 3 chats")
        ->toContain("## Trading (papier)\n\nDit onderdeel kon niet worden gemaakt.\n\nPapier, geen echt geld, geen advies")
        ->toContain('Uitgeschakeld: Opener (Sales)');
    Exceptions::assertReported(fn (RuntimeException $e) => $e->getMessage() === 'kapot');
});
