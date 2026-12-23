<?php

namespace App\Services\Documents;

/** Whole cents only. VAT is computed once per rate over the sum of the lines, rounded half up. */
class Money
{
    /**
     * @param  list<array{cents:int, quantity:int, vat_bp:int}>  $lines
     * @return array{net:int, vat:int, gross:int}
     */
    public static function totals(array $lines): array
    {
        $perRate = [];
        foreach ($lines as $line) {
            $perRate[$line['vat_bp']] = ($perRate[$line['vat_bp']] ?? 0) + $line['cents'] * $line['quantity'];
        }
        $net = array_sum($perRate);
        $vat = 0;
        foreach ($perRate as $rate => $amount) {
            $vat += intdiv($amount * $rate + 5000, 10000);
        }

        return ['net' => $net, 'vat' => $vat, 'gross' => $net + $vat];
    }

    public static function euro(int $cents): string
    {
        return '€ '.number_format($cents / 100, 2, ',', '.');
    }
}
