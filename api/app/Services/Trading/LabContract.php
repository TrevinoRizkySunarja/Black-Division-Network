<?php

namespace App\Services\Trading;

use App\Models\PaperPosition;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Checks a set of lab results against the contract in docs/api-contract.md. Written out by hand: a full set holds
 * over 100,000 numbers, and Laravel's wildcard rules take minutes and gigabytes on that.
 *
 * It also holds the lab to its own promise: a verdict above "none" needs 30 unseen trades and an interval above zero.
 */
class LabContract
{
    public const MAX_RESULTS = 100;

    public const MAX_CANDLES = 300;

    public const MAX_EQUITY = 400;

    public const SIDES = ['long', 'long_short'];

    public const TIMEFRAMES = ['1h', '4h', '1d'];

    public const VERDICTS = ['none', 'weak', 'strong_so_far'];

    public const MIN_TRADES = 30;

    /** The big lists, left out of the overview. */
    public const SERIES = ['candles', 'trades_list', 'equity'];

    private const FIELDS = [
        'id', 'strategy', 'name', 'rule', 'pair', 'timeframe', 'side', 'from', 'to', 'params', 'combinations',
        'net_return', 'benchmark_return', 'max_drawdown', 'benchmark_drawdown', 'trades', 'win_rate', 'profit_factor',
        'sharpe', 'mean_trade', 'interval', 'verdict', 'why', ...self::SERIES,
    ];

    /** Later than any candle this lab will see (2100); a time in milliseconds is far above it. */
    private const MAX_TS = 4102444800;

    private string $at = '';

    /** @return array{made_at: Carbon, results: list<array<string, mixed>>} */
    public function check(array $data): array
    {
        $this->at = '';
        $this->keys($data, ['made_at', 'results']);
        $madeAt = $this->date($data['made_at'], 'made_at');
        $this->that($madeAt->lessThan(now()->addMinutes(5)), 'made_at', 'lies in the future');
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

    private function result(array $r): void
    {
        $this->keys($r, self::FIELDS);

        $this->that(is_string($r['strategy']) && preg_match('/^[a-z][a-z0-9_]{1,39}$/', $r['strategy']) === 1, 'strategy', 'must be a short lower-case name');
        $this->oneOf($r, 'pair', PaperPosition::PAIRS);
        $this->oneOf($r, 'timeframe', self::TIMEFRAMES);
        $this->oneOf($r, 'side', self::SIDES);
        $this->oneOf($r, 'verdict', self::VERDICTS);
        $id = implode(':', [$r['strategy'], str_replace('/', '-', $r['pair']), $r['timeframe'], $r['side']]);
        $this->that($r['id'] === $id, 'id', "must be {$id}");
        foreach (['name' => 80, 'rule' => 400, 'why' => 400] as $field => $max) {
            $this->that(is_string($r[$field]) && trim($r[$field]) !== '' && mb_strlen($r[$field]) <= $max, $field, "must be a text of at most {$max} characters");
        }
        $this->that($this->date($r['from'], 'from')->lessThanOrEqualTo($this->date($r['to'], 'to')), 'to', 'lies before from');

        $this->that(is_array($r['params']) && count($r['params']) <= 12, 'params', 'must be an object with at most 12 values');
        foreach ($r['params'] as $name => $value) {
            $this->that(is_string($name) && strlen($name) <= 40, 'params', 'must be an object with names');
            $this->that($this->finite($value) || (is_string($value) && mb_strlen($value) <= 40), "params.{$name}", 'must be a number or a short text');
        }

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
        if ($r['interval'] !== null) {
            $this->row($r['interval'], 'interval', 2);
            $this->number($r['interval'][0], 'interval');
            $this->number($r['interval'][1], 'interval', $r['interval'][0]);
        }
        // Not "> 0": the lab rounds, so a hair above zero arrives as 0.
        $this->that($r['verdict'] === 'none' || ($r['trades'] >= self::MIN_TRADES && $r['interval'] !== null && $r['interval'][0] >= 0),
            'verdict', 'needs at least '.self::MIN_TRADES.' trades and an interval above zero');

        $this->candles($this->rows($r, 'candles', self::MAX_CANDLES));
        $this->trades($this->rows($r, 'trades_list', self::MAX_CANDLES), $r['side']);
        $this->equity($this->rows($r, 'equity', self::MAX_EQUITY));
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

    private function rows(array $r, string $field, int $max): array
    {
        $this->that(is_array($r[$field]) && array_is_list($r[$field]), $field, 'must be a list');
        $this->that(count($r[$field]) <= $max, $field, "may hold at most {$max} rows");

        return $r[$field];
    }

    private function row(mixed $row, string $where, int $size): void
    {
        $this->that(is_array($row) && array_is_list($row) && count($row) === $size, $where, "must be a list of {$size} numbers");
    }

    /** Whole seconds since 1970, not before $min. */
    private function time(mixed $value, string $where, int $min): int
    {
        $this->that(is_int($value) && $value >= $min && $value <= self::MAX_TS, $where, 'must be a time in whole seconds, in order');

        return $value;
    }

    private function price(mixed $value, string $where): void
    {
        $this->that($this->finite($value) && $value > 0, $where, 'must be a price above zero');
    }

    private function number(mixed $value, string $where, int|float|null $min = null, int|float|null $max = null, bool $nullable = false): void
    {
        if ($nullable && $value === null) {
            return;
        }
        $this->that($this->finite($value) && ($min === null || $value >= $min) && ($max === null || $value <= $max), $where, 'is not a valid number');
    }

    private function count(array $r, string $field, int $min): void
    {
        $this->that(is_int($r[$field]) && $r[$field] >= $min && $r[$field] <= 1_000_000, $field, "must be a whole number from {$min}");
    }

    private function oneOf(array $r, string $field, array $values): void
    {
        $this->that(in_array($r[$field], $values, true), $field, 'must be one of '.implode(', ', $values));
    }

    private function date(mixed $value, string $where): Carbon
    {
        $this->that(is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}/', $value) === 1, $where, 'must be an ISO date');
        try {
            return Carbon::parse($value)->utc();
        } catch (Throwable) {
            $this->that(false, $where, 'must be an ISO date');
        }
    }

    private function keys(array $data, array $wanted, string $where = ''): void
    {
        foreach ($wanted as $key) {
            $this->that(array_key_exists($key, $data), $where.$key, 'is missing');
        }
        foreach (array_diff(array_keys($data), $wanted) as $key) {
            $this->that(false, $where.$key, 'is not part of the contract');
        }
    }

    private function finite(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }

    private function that(bool $ok, string $where, string $problem): void
    {
        if (! $ok) {
            $where = rtrim($this->at.$where, '.');
            throw ValidationException::withMessages([$where => "{$where} {$problem}."]);
        }
    }
}
