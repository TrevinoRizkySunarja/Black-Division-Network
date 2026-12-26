<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Text as a person types it. Control characters are refused and never quietly removed, and so are the invisible marks
 * that turn the reading direction around (they make "gpj.exe" look like "exe.jpg").
 */
class PlainText implements ValidationRule
{
    public function __construct(private readonly bool $lines = false, private readonly bool $noHtml = false) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            return; // the "string" rule says so
        }
        $text = $this->lines ? str_replace(["\r\n", "\n", "\t"], ' ', $value) : $value;
        // preg_match gives false on broken UTF-8, which is refused too.
        if (preg_match('/[\p{Cc}\x{2028}\x{2029}\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', $text) !== 0) {
            $fail($this->lines ? 'Dit veld bevat tekens die niet mogen (stuurtekens).'
                : 'Dit veld is één regel gewone tekst, zonder stuurtekens.');
        } elseif ($this->noHtml && preg_match('/<\/?[a-z!][^>]*>/i', $value) === 1) {
            $fail('Gebruik gewone tekst, zonder HTML.');
        }
    }
}
