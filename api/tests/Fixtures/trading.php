<?php

/* Valid examples of what the trading agents send. Shared by the tests of the lab, the pilot and its jobs. */

function labResult(array $overrides = []): array
{
    $result = $overrides + [
        'strategy' => 'ema_trend', 'name' => 'EMA-trend', 'rule' => 'Koop als het snelle gemiddelde boven het trage komt.', 'pair' => 'BTC/EUR',
        'timeframe' => '1d', 'side' => 'long', 'from' => '2025-01-01', 'to' => '2026-12-20', 'params' => ['fast' => 20, 'slow' => 50], 'combinations' => 24,
        'net_return' => 0.031, 'benchmark_return' => 0.12, 'max_drawdown' => 0.08, 'benchmark_drawdown' => 0.3, 'trades' => 41, 'win_rate' => 0.39,
        'profit_factor' => 1.1, 'sharpe' => 0.4, 'mean_trade' => 0.0011, 'interval' => [-0.004, 0.006], 'verdict' => 'none', 'why' => 'Het interval bevat nul.',
        'candles' => [[1766016000, 100, 110, 95, 105.5], [1766102400, 105.5, 108, 101, 102]],
        'trades_list' => [['side' => 'long', 'in_ts' => 1766016000, 'in_price' => 100, 'out_ts' => 1766102400, 'out_price' => 102, 'net' => 0.0149]],
        'equity' => [[1766016000, 1, 1], [1766102400, 1.0149, 1.02]],
    ];

    return $overrides + ['id' => "{$result['strategy']}:".str_replace('/', '-', $result['pair']).":{$result['timeframe']}:{$result['side']}"] + $result;
}

/** Settings that differ from the defaults, so a test sees whether they were really stored. */
function pilotSettings(array $overrides = []): array
{
    return $overrides + [
        'budget' => 10000, 'markets' => ['BTC/EUR', 'ETH/EUR', 'SPYx/USD'], 'style' => 'swing', 'strategies' => ['ema_trend', 'donchian', 'macd'], 'shorts' => false,
        'risk_per_trade' => 0.005, 'max_exposure' => 0.5, 'max_positions' => 2, 'daily_loss' => 0.02, 'max_drawdown' => 0.15,
        'evidence' => 'explore', 'adjust' => 'auto', 'review_every' => 'day',
    ];
}

function pilotChange(array $overrides = []): array
{
    return $overrides + ['id' => 'c-1', 'kind' => 'lower_risk', 'market' => null, 'before' => 0.005, 'after' => 0.0025,
        'reason' => 'De helft van de toegestane daling is bereikt (7,6% van 15%).', 'status' => 'applied', 'effect' => null];
}

function pilotReview(array $overrides = []): array
{
    return $overrides + ['id' => 'r-1', 'ts' => 1766102400, 'by' => 'rules', 'summary' => 'Twee trades, samen 12 euro verlies.', 'good' => ['Alle stops zijn gehouden.'],
        'bad' => ['De kosten waren hoger dan de winst.'], 'numbers' => ['net' => -0.0012, 'costs' => 8.1, 'benchmark' => 0.004, 'trades' => 2], 'changes' => []];
}

/** One open position: 8000 in cash and 2100 in BTC. */
function pilotReport(array $overrides = []): array
{
    return $overrides + [
        'disclaimer' => 'Papier, geen echt geld, geen advies', 'from' => '2025-12-01', 'to' => '2025-12-20', 'currency' => 'EUR', 'settings' => pilotSettings(),
        'start' => 10000, 'equity' => 10100.0, 'cash' => 8000.0, 'net_return' => 0.01, 'benchmark_return' => -0.05, 'benchmark' => 'Gelijk verdeeld kopen en vasthouden',
        'max_drawdown' => 0.03, 'costs' => 10.2, 'trades_count' => 1, 'win_rate' => 0, 'mean_trade' => -0.012, 'interval' => null, 'verdict' => 'none',
        'why' => 'Maar 1 trade; onder de 30 valt er niets te zeggen.', 'status' => 'trading', 'now' => 'Houdt BTC/EUR vast; de stop staat op 81.000.',
        'risk' => ['per_trade' => 0.0025, 'setting' => 0.005, 'exposure' => 0.21, 'day_loss' => 0, 'drawdown' => 0.01],
        'markets' => [
            ['market' => 'BTC/EUR', 'timeframe' => '4h', 'rule' => 'ema_trend', 'rule_name' => 'EMA-trend', 'params' => ['fast' => 20, 'slow' => 50], 'state' => 'active', 'why' => 'Beste in de training.', 'price' => 84000, 'trades' => 1, 'net' => -0.012],
            ['market' => 'SPYx/USD', 'timeframe' => '1d', 'rule' => null, 'rule_name' => null, 'params' => (object) [], 'state' => 'cash', 'why' => 'Geen regel hield stand.', 'price' => 690.1, 'trades' => 0, 'net' => 0],
        ],
        'positions' => [['market' => 'BTC/EUR', 'side' => 'long', 'rule' => 'ema_trend', 'opened_ts' => 1766016000, 'entry' => 80000, 'stop' => 79500, 'target' => null, 'size' => 0.025, 'value' => 2100, 'pnl' => 100]],
        'trades' => [['market' => 'BTC/EUR', 'side' => 'long', 'rule' => 'ema_trend', 'in_ts' => 1765900000, 'in_price' => 80000, 'out_ts' => 1765990000, 'out_price' => 79300, 'size' => 0.025, 'costs' => 10, 'pnl' => -27.5, 'net' => -0.012, 'reason' => 'stop']],
        'equity_curve' => [[1766000000, 10000, 10000], [1766016000, 10100, 9500]],
        'reviews' => [], 'log' => [['ts' => 1766016000, 'market' => 'BTC/EUR', 'kind' => 'open', 'text' => 'Gekocht op 80.000.'], ['ts' => 1766016000, 'market' => null, 'kind' => 'look', 'text' => 'Nieuwe candle.']],
    ];
}

function candleStat(array $overrides = []): array
{
    return $overrides + ['pattern' => 'hammer', 'timeframe' => '1d', 'count' => 41, 'mean_move' => 0.002, 'baseline' => 0.001, 'difference' => 0.001,
        'interval' => [-0.004, 0.006], 'verdict' => 'none', 'why' => 'Nul zit in de marge, dus dit kan toeval zijn.'];
}
