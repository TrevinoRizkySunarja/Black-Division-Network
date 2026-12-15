<?php

namespace App\Support;

use RuntimeException;

/** Refuses to run outside local/testing with placeholder or short shared secrets (OWASP A05/A07). */
final class SecretsCheck
{
    /** @param array<string, string|null> $secrets */
    public static function assertSafe(string $environment, array $secrets): void
    {
        if (in_array($environment, ['local', 'testing'], true)) {
            return;
        }

        foreach ($secrets as $name => $value) {
            $value = (string) $value;
            if (str_starts_with($value, 'change-me') || strlen($value) < 32) {
                throw new RuntimeException("{$name} must be a random value of at least 32 characters in {$environment}.");
            }
        }
    }
}
