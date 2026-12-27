<?php

use App\Http\Middleware\BodySize;
use App\Models\AgentEvent;
use App\Models\LabResult;
use App\Models\Report;
use App\Services\Trading\LabContract;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

require_once __DIR__.'/../Fixtures/trading.php';

function labPut(array $results, ?string $madeAt = null): TestResponse
{
    return test()->putJson('/api/service/trading/lab', ['made_at' => $madeAt ?? now()->toIso8601String(), 'results' => $results], ['X-Service-Token' => 'test-service-token']);
}

function labReader(): void
{
    test()->actingAs(oldTeamMember('viewer'), 'sanctum');
}

it('without results the lab is empty and still has the disclaimer', function () {
    $this->getJson('/api/trading/lab')->assertUnauthorized();
    labReader();

    $this->getJson('/api/trading/lab')->assertOk()->assertExactJson(['made_at' => null, 'disclaimer' => 'Papier, geen echt geld, geen advies', 'results' => []]);
    $this->getJson('/api/trading/lab/ema_trend:BTC-EUR:1d:long')->assertNotFound();
});

it('the list leaves out the series and the detail has everything', function () {
    $this->freezeSecond();
    $full = labResult();
    labPut([$full, labResult(['strategy' => 'donchian', 'params' => (object) [], 'win_rate' => null, 'profit_factor' => null, 'interval' => null, 'trades' => 0])])
        ->assertOk()->assertExactJson(['data' => ['results' => 2]]);
    labReader();

    $list = $this->getJson('/api/trading/lab')->assertOk()->assertJsonPath('made_at', now()->toJSON())
        ->assertJsonPath('disclaimer', 'Papier, geen echt geld, geen advies')->assertJsonCount(2, 'results');
    expect($list->json('results.0'))->toEqual(array_diff_key($full, array_flip(['candles', 'trades_list', 'equity'])))
        ->and($list->getContent())->toContain('"params":{}');

    $detail = $this->getJson('/api/trading/lab/'.$full['id'])->assertOk();
    expect($detail->json())->toEqual($full + ['made_at' => now()->toJSON(), 'disclaimer' => 'Papier, geen echt geld, geen advies']);
});

it('a new set replaces the old one', function () {
    labPut([labResult(), labResult(['strategy' => 'donchian'])])->assertOk();
    labPut([labResult(['strategy' => 'momentum'])])->assertOk();

    expect(LabResult::pluck('key')->all())->toBe(['momentum:BTC-EUR:1d:long'])
        ->and(AgentEvent::where('type', 'trading.lab')->latest('id')->first())
        ->agent->toBe('trading_reflector')->summary->toBe('Strategielab: 1 getest: 0 tot nu toe sterk bewijs, 0 zwak bewijs, 1 geen bewijs');
});

it('needs the service token', function () {
    $this->putJson('/api/service/trading/lab', ['made_at' => now()->toIso8601String(), 'results' => [labResult()]])->assertUnauthorized();
});

it('refuses a set that breaks the contract and keeps the old one', function (string $field, Closure $change) {
    labPut([labResult(['strategy' => 'momentum'])])->assertOk();

    labPut([$change(labResult())])->assertUnprocessable()->assertJsonValidationErrors("results.0{$field}");
    expect(LabResult::pluck('key')->all())->toBe(['momentum:BTC-EUR:1d:long']);
})->with([
    'missing field' => ['.sharpe', fn (array $r) => array_diff_key($r, ['sharpe' => 1])],
    'extra field' => ['.advice', fn (array $r) => $r + ['advice' => 'koop']],
    'id' => ['.id', fn (array $r) => ['id' => '../x'] + $r],
    'pair' => ['.pair', fn (array $r) => ['pair' => 'DOGE/EUR'] + $r],
    'stock token both ways' => ['.side', fn (array $r) => labResult(['pair' => 'AAPLx/USD', 'side' => 'long_short'])],
    'stock token on 15 minutes' => ['.timeframe', fn (array $r) => labResult(['pair' => 'SPYx/USD', 'timeframe' => '15m'])],
    'stock token on 4 hours' => ['.timeframe', fn (array $r) => labResult(['pair' => 'SPYx/USD', 'timeframe' => '4h'])],
    'timeframe' => ['.timeframe', fn (array $r) => ['timeframe' => '1m'] + $r],
    'verdict' => ['.verdict', fn (array $r) => ['verdict' => 'buy'] + $r],
    'verdict with too few trades' => ['.verdict', fn (array $r) => ['verdict' => 'weak', 'interval' => [0.001, 0.01], 'trades' => 29] + $r],
    'verdict while the interval holds zero' => ['.verdict', fn (array $r) => ['verdict' => 'strong_so_far'] + $r],
    'number as text' => ['.net_return', fn (array $r) => ['net_return' => '0.03'] + $r],
    'win rate above 1' => ['.win_rate', fn (array $r) => ['win_rate' => 39] + $r],
    'interval upside down' => ['.interval', fn (array $r) => ['interval' => [0.1, -0.1]] + $r],
    'period upside down' => ['.to', fn (array $r) => ['to' => '2024-01-01'] + $r],
    'params as a list' => ['.params', fn (array $r) => ['params' => [20, 50]] + $r],
    'candle without a close' => ['.candles.0', fn (array $r) => ['candles' => [[1766016000, 1, 2, 1]]] + $r],
    'candle time in milliseconds' => ['.candles.0', fn (array $r) => ['candles' => [[1766016000000, 100, 110, 95, 105]]] + $r],
    'candles out of order' => ['.candles.1', fn (array $r) => ['candles' => array_reverse($r['candles'])] + $r],
    'high below close' => ['.candles.0', fn (array $r) => ['candles' => [[1766016000, 100, 101, 95, 105]]] + $r],
    'short in a long test' => ['.trades_list.0.side', fn (array $r) => ['trades_list' => [['side' => 'short'] + $r['trades_list'][0]]] + $r],
    'trade that ends before it starts' => ['.trades_list.0.out_ts', fn (array $r) => ['trades_list' => [['out_ts' => 1766015999] + $r['trades_list'][0]]] + $r],
    'equity that does not start at 1' => ['.equity.0', fn (array $r) => ['equity' => [[1766016000, 10000, 1]]] + $r],
    'too many candles' => ['.candles', fn (array $r) => ['candles' => array_fill(0, 301, [1, 1, 1, 1, 1])] + $r],
    'too many equity points' => ['.equity', fn (array $r) => ['equity' => array_fill(0, 401, [1, 1, 1])] + $r],
]);

it('refuses an empty set, too many results, a double id and a time in the future', function () {
    labPut([])->assertJsonValidationErrors('results');
    labPut(array_fill(0, 401, labResult()))->assertJsonValidationErrors('results');
    labPut([labResult(), labResult()])->assertJsonValidationErrors('results.1.id');
    labPut([labResult()], now()->addDay()->toIso8601String())->assertJsonValidationErrors('made_at');
    labPut([labResult()], 'gisteren')->assertJsonValidationErrors('made_at');
    $this->putJson('/api/service/trading/lab', [], ['X-Service-Token' => 'test-service-token'])->assertJsonValidationErrors('made_at');
    expect(LabResult::count())->toBe(0);
});

it('takes a full daily set of 400 results, within the time and memory of a normal web server', function () {
    // Every list about as long as a real run makes it.
    $start = 1766016000;
    $big = [
        'candles' => array_map(fn ($i) => [$start + $i * 3600, 84321.1, 84999.9, 83111.5, 84500.2], range(0, 299)),
        'trades_list' => array_map(fn ($i) => ['side' => 'long', 'in_ts' => $start + $i * 7200, 'in_price' => 84321.12, 'out_ts' => $start + $i * 7200 + 3600, 'out_price' => 84500.33, 'net' => -0.003412], range(0, 49)),
        'equity' => array_map(fn ($i) => [$start + $i * 3600, $i ? 1.01234 : 1, $i ? 1.05432 : 1], range(0, 399)),
    ];
    $results = array_map(fn ($i) => labResult(['strategy' => "strategie_{$i}"] + $big), range(1, 400));
    expect(strlen(json_encode($results)))->toBeGreaterThan(8 * 1024 * 1024)->toBeLessThan(BodySize::LAB_MAX);

    $before = microtime(true);
    app(LabContract::class)->check(['made_at' => now()->toIso8601String(), 'results' => $results]);
    expect(microtime(true) - $before)->toBeLessThan(5.0);

    labPut($results)->assertOk()->assertJsonPath('data.results', 400);
    expect(LabResult::count())->toBe(400);
});

it('knows the new rules and the stock tokens', function () {
    $new = ['macd', 'supertrend', 'keltner', 'opening_range', 'vwap_reversion', 'inside_bar', 'engulfing_trend', 'turtle'];
    $stocks = ['AAPLx/USD', 'NVDAx/USD', 'TSLAx/USD', 'SPYx/USD', 'QQQx/USD'];
    $results = [];
    foreach ($new as $strategy) {
        foreach ($stocks as $pair) {
            $results[] = labResult(['strategy' => $strategy, 'pair' => $pair]);
        }
    }

    labPut($results)->assertOk()->assertJsonPath('data.results', 40);
    labReader();
    $this->getJson('/api/trading/lab/turtle:QQQx-USD:1d:long')->assertOk()->assertJsonPath('pair', 'QQQx/USD');
});

it('only the calls of the agents with the service token may have a large body', function () {
    $token = ['X-Service-Token' => 'test-service-token'];
    $call = fn (string $method, string $path, float $mb, array $headers) => $this->call($method, $path, [], [], [],
        $this->transformHeadersToServerVars($headers + ['Accept' => 'application/json', 'Content-Type' => 'application/json']) + ['CONTENT_LENGTH' => (int) ($mb * 1024 * 1024)], '{}');
    $job = '/api/service/trading/jobs/0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b';

    // [address, takes, refuses]
    foreach ([['lab', 20, 21], ['pilot', 4, 4.1], ['candle-stats', 0.5, 0.6]] as [$path, $fits, $large]) {
        $call('PUT', "/api/service/trading/{$path}", $fits, $token)->assertUnprocessable(); // read, and refused for its content
        $call('PUT', "/api/service/trading/{$path}", $large, $token)->assertStatus(413);
        $call('PUT', "/api/service/trading/{$path}", 3000, ['X-Service-Token' => 'wrong'])->assertStatus(413);
    }
    $call('PUT', $job, 2, $token)->assertNotFound();
    $call('PUT', $job, 2.1, $token)->assertStatus(413);
    $call('POST', '/api/service/events', 3000, $token)->assertStatus(413);
});

it('the trading section of the report has a line about the lab', function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => '# Rapport'])]);
    $this->travelTo(CarbonImmutable::parse('2026-12-24 06:00:00', 'UTC'));
    labPut([labResult(), labResult(['strategy' => 'donchian', 'verdict' => 'weak', 'interval' => [0.001, 0.01]])])->assertOk();

    $this->artisan('blackdivision:morning-report')->assertSuccessful();
    expect(Report::sole()->body)->toBe("# Rapport\n\n## Trading (papier)\n\n- Strategielab (24-12 07:00): 2 getest: 0 tot nu toe sterk bewijs, 1 zwak bewijs, 1 geen bewijs\n\nPapier, geen echt geld, geen advies");

    // Old news on a quiet desk: no section.
    $this->travel(2)->days();
    $this->artisan('blackdivision:morning-report')->assertSuccessful();
    expect(Report::latest('date')->first()->body)->toBe('# Rapport');
});
