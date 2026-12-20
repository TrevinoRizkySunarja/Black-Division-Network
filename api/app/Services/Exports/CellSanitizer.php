<?php

namespace App\Services\Exports;

/** OWASP CSV/formula injection guard: a text cell that Excel could read as a formula gets a leading apostrophe. */
class CellSanitizer
{
    public static function text(mixed $value): string
    {
        $text = (string) ($value ?? '');

        return $text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'".$text : $text;
    }
}
