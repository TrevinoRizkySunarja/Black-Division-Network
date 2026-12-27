<?php

namespace App\Services\Trading;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** What a person may set, and between which limits. The agents have the same limits; both check. */
final class PilotSettings
{
    public const RANGES = [
        'budget' => ['min' => 1000, 'max' => 100000],
        'risk_per_trade' => ['min' => 0.0025, 'max' => 0.01],
        'max_exposure' => ['min' => 0.1, 'max' => 1],
        'max_positions' => ['min' => 1, 'max' => 6],
        'daily_loss' => ['min' => 0.01, 'max' => 0.05],
        'max_drawdown' => ['min' => 0.05, 'max' => 0.3],
    ];

    /** The fastest timeframe per style: crypto, stock tokens. */
    public const STYLES = ['day' => ['15m', '1h'], 'swing' => ['4h', '1d'], 'position' => ['1d', '1d']];

    public const EVIDENCE = ['explore', 'strict'];

    public const ADJUST = ['auto', 'ask'];

    public const REVIEWS = ['day', 'week'];

    /** Careful on purpose: a person who only presses start gets this. */
    public const DEFAULTS = [
        'budget' => 10000, 'markets' => ['BTC/EUR', 'ETH/EUR'], 'style' => 'swing',
        'strategies' => ['ema_trend', 'donchian', 'rsi_pullback', 'macd', 'inside_bar'], 'shorts' => false,
        'risk_per_trade' => 0.005, 'max_exposure' => 0.5, 'max_positions' => 3, 'daily_loss' => 0.02, 'max_drawdown' => 0.15,
        'evidence' => 'explore', 'adjust' => 'auto', 'review_every' => 'day',
    ];

    /** For the form: what can be chosen. */
    public static function limits(): array
    {
        return self::RANGES + [
            'markets' => ['crypto' => Markets::CRYPTO, 'stocks' => Markets::STOCKS],
            'style' => array_keys(self::STYLES),
            'strategies' => Markets::STRATEGIES,
            'intraday_only' => Markets::INTRADAY,
            'evidence' => self::EVIDENCE,
            'adjust' => self::ADJUST,
            'review_every' => self::REVIEWS,
        ];
    }

    /**
     * The settings with real numbers and booleans, in a fixed order.
     *
     * @param  string  $in  the name of the field they came in, for the errors
     *
     * @throws ValidationException
     */
    public static function check(mixed $settings, string $in = 'settings'): array
    {
        $between = fn (string $field) => 'between:'.implode(',', self::RANGES[$field]);
        $list = fn (string $field, array $options) => [
            "{$in}.{$field}" => ['required', 'array', 'list', 'min:1', 'max:'.count($options)],
            "{$in}.{$field}.*" => ['required', 'string', 'distinct:strict', Rule::in($options)],
        ];

        $data = Validator::make([$in => $settings], [
            $in => ['required', 'array:'.implode(',', array_keys(self::DEFAULTS))], // anything else is refused
            "{$in}.budget" => ['required', 'integer', $between('budget')],
            ...$list('markets', Markets::ALL),
            "{$in}.style" => ['required', Rule::in(array_keys(self::STYLES))],
            ...$list('strategies', Markets::STRATEGIES),
            "{$in}.shorts" => ['required', 'boolean'],
            "{$in}.risk_per_trade" => ['required', 'numeric', $between('risk_per_trade')],
            "{$in}.max_exposure" => ['required', 'numeric', $between('max_exposure')],
            "{$in}.max_positions" => ['required', 'integer', $between('max_positions')],
            "{$in}.daily_loss" => ['required', 'numeric', $between('daily_loss')],
            "{$in}.max_drawdown" => ['required', 'numeric', $between('max_drawdown')],
            "{$in}.evidence" => ['required', Rule::in(self::EVIDENCE)],
            "{$in}.adjust" => ['required', Rule::in(self::ADJUST)],
            "{$in}.review_every" => ['required', Rule::in(self::REVIEWS)],
        ])->validate()[$in];

        if ($data['style'] !== 'day' && array_diff($data['strategies'], Markets::INTRADAY) === []) {
            throw ValidationException::withMessages(["{$in}.strategies" => 'Deze regels werken alleen bij daytrading. Kies er een regel bij, of een andere stijl.']);
        }

        foreach (['budget', 'max_positions'] as $field) {
            $data[$field] = (int) $data[$field];
        }
        foreach (['risk_per_trade', 'max_exposure', 'daily_loss', 'max_drawdown'] as $field) {
            $data[$field] = (float) $data[$field];
        }
        $data['shorts'] = (bool) $data['shorts'];

        return array_replace(self::DEFAULTS, $data);
    }

    /** The same settings? The order of a list and 1 or 1.0 make no difference. */
    public static function same(array $a, array $b): bool
    {
        if (count($a) !== count($b) || array_diff_key($a, $b) !== []) {
            return false;
        }
        foreach ($a as $field => $value) {
            $other = $b[$field];
            $same = match (true) {
                is_array($value) && is_array($other) => count($value) === count($other) && array_diff($value, $other) === [],
                (is_int($value) || is_float($value)) && (is_int($other) || is_float($other)) => abs($value - $other) < 1e-9,
                default => $value === $other,
            };
            if (! $same) {
                return false;
            }
        }

        return true;
    }
}
