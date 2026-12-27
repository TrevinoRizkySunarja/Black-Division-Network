<?php

namespace App\Services\Trading;

use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Small checks for what the trading agents send. Written out by hand: a full set holds over 100,000 numbers, and
 * Laravel's wildcard rules take minutes and gigabytes on that. The first thing that is off refuses the whole call.
 */
abstract class Contract
{
    public const VERDICTS = ['none', 'weak', 'strong_so_far'];

    /** A verdict above "none" needs this many trades. */
    public const MIN_TRADES = 30;

    /** Later than any candle we will see (2100); a time in milliseconds is far above it. */
    private const MAX_TS = 4102444800;

    /** Goes in front of every name in an error: "results.3.". */
    protected string $at = '';

    /** The promise of the lab and the pilot. Not "> 0": they round, so a hair above zero arrives as 0. */
    protected function verdict(array $r, int $count): void
    {
        $this->oneOf($r, 'verdict', self::VERDICTS);
        $this->that($r['verdict'] === 'none' || ($count >= self::MIN_TRADES && $r['interval'] !== null && $r['interval'][0] >= 0),
            'verdict', 'needs at least '.self::MIN_TRADES.' cases and an interval above zero');
    }

    protected function interval(mixed $value, string $where = 'interval'): void
    {
        if ($value !== null) {
            $this->row($value, $where, 2);
            $this->number($value[0], $where);
            $this->number($value[1], $where, $value[0]);
        }
    }

    /** Plain text or markdown source; control characters other than a new line or a tab are refused. */
    protected function text(mixed $value, string $where, int $max, bool $nullable = false): void
    {
        if ($nullable && $value === null) {
            return;
        }
        $this->that(is_string($value) && trim($value) !== '' && mb_strlen($value) <= $max && preg_match('/[^\P{Cc}\n\r\t]/u', $value) === 0,
            $where, "must be a text of at most {$max} characters");
    }

    /** The settings of a rule: names with a number or a short text. */
    protected function params(mixed $params, string $where = 'params'): void
    {
        $this->that(is_array($params) && count($params) <= 12, $where, 'must be an object with at most 12 values');
        foreach ($params as $name => $value) {
            $this->that(is_string($name) && strlen($name) <= 40, $where, 'must be an object with names');
            $this->that($this->finite($value) || (is_string($value) && mb_strlen($value) <= 40), "{$where}.{$name}", 'must be a number or a short text');
        }
    }

    protected function madeAt(mixed $value): Carbon
    {
        $madeAt = $this->date($value, 'made_at');
        $this->that($madeAt->lessThan(now()->addMinutes(5)), 'made_at', 'lies in the future');

        return $madeAt;
    }

    /** @return list<array<string, mixed>> a list of objects with exactly these fields */
    protected function objects(array $r, string $field, int $max, array $keys): array
    {
        foreach ($this->rows($r, $field, $max) as $i => $row) {
            $this->that(is_array($row), "{$field}.{$i}", 'must be an object');
            $this->keys($row, $keys, "{$field}.{$i}.");
        }

        return $r[$field];
    }

    protected function rows(array $r, string $field, int $max): array
    {
        $this->that(is_array($r[$field]) && array_is_list($r[$field]), $field, 'must be a list');
        $this->that(count($r[$field]) <= $max, $field, "may hold at most {$max} rows");

        return $r[$field];
    }

    protected function row(mixed $row, string $where, int $size): void
    {
        $this->that(is_array($row) && array_is_list($row) && count($row) === $size, $where, "must be a list of {$size} numbers");
    }

    /** Whole seconds since 1970, not before $min. */
    protected function time(mixed $value, string $where, int $min): int
    {
        $this->that(is_int($value) && $value >= $min && $value <= self::MAX_TS, $where, 'must be a time in whole seconds, in order');

        return $value;
    }

    protected function price(mixed $value, string $where): void
    {
        $this->that($this->finite($value) && $value > 0, $where, 'must be a price above zero');
    }

    protected function number(mixed $value, string $where, int|float|null $min = null, int|float|null $max = null, bool $nullable = false): void
    {
        if ($nullable && $value === null) {
            return;
        }
        $this->that($this->finite($value) && ($min === null || $value >= $min) && ($max === null || $value <= $max), $where, 'is not a valid number');
    }

    protected function count(array $r, string $field, int $min, string $where = ''): void
    {
        $this->that(is_int($r[$field]) && $r[$field] >= $min && $r[$field] <= 1_000_000, $where.$field, "must be a whole number from {$min}");
    }

    protected function oneOf(array $r, string $field, array $values, string $where = ''): void
    {
        $this->that(in_array($r[$field], $values, true), $where.$field, 'must be one of '.implode(', ', $values));
    }

    protected function date(mixed $value, string $where): Carbon
    {
        $this->that(is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}/', $value) === 1, $where, 'must be an ISO date');
        try {
            return Carbon::parse($value)->utc();
        } catch (Throwable) {
            $this->that(false, $where, 'must be an ISO date');
        }
    }

    protected function keys(array $data, array $wanted, string $where = ''): void
    {
        foreach ($wanted as $key) {
            $this->that(array_key_exists($key, $data), $where.$key, 'is missing');
        }
        foreach (array_diff(array_keys($data), $wanted) as $key) {
            $this->that(false, $where.$key, 'is not part of the contract');
        }
    }

    protected function finite(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }

    protected function that(bool $ok, string $where, string $problem): void
    {
        if (! $ok) {
            $where = rtrim($this->at.$where, '.');
            throw ValidationException::withMessages([$where => "{$where} {$problem}."]);
        }
    }
}
