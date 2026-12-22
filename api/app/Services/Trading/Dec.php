<?php

namespace App\Services\Trading;

use InvalidArgumentException;
use RoundingMode;

/**
 * Decimal strings for the paper ledger (bcmath). Floats never carry money: input from JSON is turned into a
 * plain decimal string first, then rounded to the column's scale.
 */
final class Dec
{
    /** Prices and sizes. */
    public const PRICE = 8;

    public const FEE = 4;

    public const CASH = 2;

    /** Scale for intermediate products (price x size), so nothing is lost before the final rounding. */
    public const WORK = 16;

    public static function of(mixed $value, int $scale, RoundingMode $mode = RoundingMode::HalfAwayFromZero): string
    {
        return bcround(self::plain($value), $scale, $mode);
    }

    /** A money amount for display: 2 decimals, half away from zero. */
    public static function money(string $value): string
    {
        return bcround($value, self::CASH);
    }

    /** Dutch notation for reports: "€ 10.009,25", or with a sign for P&L: "€ +9,25", "€ -1,50". */
    public static function euro(string $amount, bool $signed = false): string
    {
        $value = self::money($amount);
        $negative = bccomp($value, '0', self::CASH) < 0;
        [$whole, $cents] = explode('.', ltrim($value, '-'));
        $whole = strrev(implode('.', str_split(strrev($whole), 3)));
        $sign = $negative ? '-' : ($signed ? '+' : '');

        return "€ {$sign}{$whole},{$cents}";
    }

    private static function plain(mixed $value): string
    {
        if (is_int($value)) {
            return (string) $value;
        }

        if (is_string($value) && preg_match('/^\s*[+-]?\d+(\.\d+)?\s*$/', $value) === 1) {
            return ltrim(trim($value), '+');
        }

        // Floats and strings such as "4.0E-5": PHP's shortest round-trip form ("10012.345", not
        // "10012.344999..."), with any exponent written out, because bcmath only reads plain decimals.
        if (is_numeric($value) && is_finite((float) $value)) {
            $text = (string) (float) $value;
            if (preg_match('/^([+-]?\d+(?:\.\d+)?)E([+-]?\d+)$/i', $text, $m) === 1) {
                return bcmul($m[1], bcpow('10', (string) (int) $m[2], 40), 40);
            }

            return $text;
        }

        throw new InvalidArgumentException('Not a finite number.');
    }
}
