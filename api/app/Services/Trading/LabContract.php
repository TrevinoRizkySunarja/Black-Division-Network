<?php

namespace App\Services\Trading;

use Illuminate\Support\Carbon;

/**
 * Checks lab results against the contract in docs/api-contract.md, and holds the lab to its own promise: a verdict
 * above "none" needs 30 unseen trades and an interval above zero.
 */
class LabContract extends Contract
{
    public const MAX_RESULTS = 400;

    public const MAX_CANDLES = 300;

    public const MAX_EQUITY = 400;

    public const SIDES = ['long', 'long_short'];

    private const REPORT_MAX = 20000;

    /** The big lists, left out of the overview. */
    public const SERIES = ['candles', 'trades_list', 'equity'];

    private const FIELDS = [
        'id', 'strategy', 'name', 'rule', 'pair', 'timeframe', 'side', 'from', 'to', 'params', 'combinations',
        'net_return', 'benchmark_return', 'max_drawdown', 'benchmark_drawdown', 'trades', 'win_rate', 'profit_factor',
        'sharpe', 'mean_trade', 'interval', 'verdict', 'why', ...self::SERIES,
    ];

    /** @return array{made_at: Carbon, results: list<array<string, mixed>>} */
    public function check(array $data): array
    {
        $this->at = '';
        $this->keys($data, ['made_at', 'results']);
        $madeAt = $this->madeAt($data['made_at']);
        $this->that(is_array($data['results']) && array_is_list($data['results']), 'results', 'must be a list');
        $this->that(count($data['results']) >= 1 && count($data['results']) <= self::MAX_RESULTS, 'results', 'must hold 1 to '.self::MAX_RESULTS.' results');

        $seen = [];
        foreach ($data['results'] as $i => $result) {
            $this->at = "results.{$i}.";
            $this->that(is_array($result), '', 'must be an object');
            $this->result($result);
            $this->that(! isset($seen[$result['id']]), 'id', 'is used twice');
            $seen[$result['id']] = true;
        }

        return ['made_at' => $madeAt, 'results' => $data['results']];
    }

    /** The result of one test that somebody asked for: about that rule on that market, with a report in words. */
    public function test(array $result, array $input): void
    {
        $this->at = 'result.';
        $this->that(array_key_exists('report_text', $result), 'report_text', 'is missing');
        $this->text($result['report_text'], 'report_text', self::REPORT_MAX);
        unset($result['report_text']);
        $this->result($result);
        foreach (['strategy' => 'strategy', 'market' => 'pair', 'timeframe' => 'timeframe', 'side' => 'side'] as $asked => $field) {
            $this->that($result[$field] === $input[$asked], $field, "is not the one that was asked for ({$input[$asked]})");
        }
    }

    private function result(array $r): void
    {
        $this->keys($r, self::FIELDS);

        $this->that(is_string($r['strategy']) && preg_match('/^[a-z][a-z0-9_]{1,39}$/', $r['strategy']) === 1, 'strategy', 'must be a short lower-case name');
        $this->oneOf($r, 'pair', Markets::ALL);
        $this->oneOf($r, 'timeframe', Markets::timeframes($r['pair']));
        $this->oneOf($r, 'side', self::sides($r['pair']));
        $id = implode(':', [$r['strategy'], str_replace('/', '-', $r['pair']), $r['timeframe'], $r['side']]);
        $this->that($r['id'] === $id, 'id', "must be {$id}");
        foreach (['name' => 80, 'rule' => 400, 'why' => 400] as $field => $max) {
            $this->text($r[$field], $field, $max);
        }
        $this->that($this->date($r['from'], 'from')->lessThanOrEqualTo($this->date($r['to'], 'to')), 'to', 'lies before from');

        $this->params($r['params']);
        $this->count($r, 'combinations', 1);
        $this->count($r, 'trades', 0);
        foreach (['net_return', 'benchmark_return'] as $field) {
            $this->number($r[$field], $field, -1); // more than everything cannot be lost
        }
        foreach (['max_drawdown', 'benchmark_drawdown'] as $field) {
            $this->number($r[$field], $field, 0, 1);
        }
        // Without trades (or without a losing one) these do not exist.
        $this->number($r['win_rate'], 'win_rate', 0, 1, nullable: true);
        $this->number($r['profit_factor'], 'profit_factor', 0, nullable: true);
        $this->number($r['sharpe'], 'sharpe', nullable: true);
        $this->number($r['mean_trade'], 'mean_trade', nullable: true);
        $this->interval($r['interval']);
        $this->verdict($r, $r['trades']);

        $this->candles($this->rows($r, 'candles', self::MAX_CANDLES));
        $this->trades($this->rows($r, 'trades_list', self::MAX_CANDLES), $r['side']);
        $this->equity($this->rows($r, 'equity', self::MAX_EQUITY));
    }

    /** @return list<string> shorting a stock token is not something the lab pretends to do */
    public static function sides(string $pair): array
    {
        return Markets::isStock($pair) ? ['long'] : self::SIDES;
    }

    private function candles(array $rows): void
    {
        $before = 0;
        foreach ($rows as $i => $row) {
            $where = "candles.{$i}";
            $this->row($row, $where, 5);
            $before = $this->time($row[0], $where, $before + 1);
            foreach ([1, 2, 3, 4] as $k) {
                $this->price($row[$k], $where);
            }
            [, $open, $high, $low, $close] = $row;
            $this->that($high >= max($open, $close, $low) && $low <= min($open, $close), $where, 'has a high or low that does not fit');
        }
    }

    private function trades(array $rows, string $side): void
    {
        foreach ($rows as $i => $row) {
            $where = "trades_list.{$i}";
            $this->that(is_array($row), $where, 'must be an object');
            $this->keys($row, ['side', 'in_ts', 'in_price', 'out_ts', 'out_price', 'net'], $where.'.');
            $this->that($row['side'] === 'long' || ($row['side'] === 'short' && $side === 'long_short'), $where.'.side', 'does not fit the tested side');
            $this->time($row['out_ts'], $where.'.out_ts', $this->time($row['in_ts'], $where.'.in_ts', 1));
            $this->price($row['in_price'], $where.'.in_price');
            $this->price($row['out_price'], $where.'.out_price');
            $this->number($row['net'], $where.'.net');
        }
    }

    private function equity(array $rows): void
    {
        $before = 0;
        foreach ($rows as $i => $row) {
            $where = "equity.{$i}";
            $this->row($row, $where, 3);
            $before = $this->time($row[0], $where, $before + 1);
            foreach ([1, 2] as $k) {
                $this->number($row[$k], $where, 0);
                $this->that($i > 0 || abs($row[$k] - 1) < 0.000001, $where, 'must start at 1');
            }
        }
    }
}
