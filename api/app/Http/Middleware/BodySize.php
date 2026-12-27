<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Middleware\ValidatePostSize;

/**
 * Laravel's body limit is PHP's post_max_size, often 2 MB. The strategy lab and the pilot send more at once, so those
 * calls have a limit of their own, and only with the service token. (PHP itself applies post_max_size to POST forms, not
 * to a PUT with JSON.)
 */
class BodySize extends ValidatePostSize
{
    public const LAB_MAX = 20 * 1024 * 1024;

    /** A set of 400 results takes about 128 MB to read and check, just what PHP often allows; this gives it room. */
    private const MEMORY = '384M';

    /** PUT /api/service/trading/... => bytes */
    private const LIMITS = [
        'lab' => self::LAB_MAX,
        'pilot' => 4 * 1024 * 1024,
        'jobs/*' => 2 * 1024 * 1024,
        'candle-stats' => 512 * 1024,
    ];

    public function handle($request, Closure $next)
    {
        $limit = $this->limit($request);
        if ($limit === null) {
            return parent::handle($request, $next);
        }
        if ((int) $request->server('CONTENT_LENGTH') > $limit) {
            throw new PostTooLargeException('The body is larger than '.round($limit / 1024 / 1024, 1).' MB.');
        }

        $allowed = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit === self::LAB_MAX && $allowed > 0 && $allowed < ini_parse_quantity(self::MEMORY)) {
            ini_set('memory_limit', self::MEMORY);
        }

        return $next($request);
    }

    private function limit($request): ?int
    {
        $token = (string) config('blackdivision.service_token');
        if (! $request->isMethod('PUT') || $token === '' || ! hash_equals($token, (string) $request->header('X-Service-Token', ''))) {
            return null;
        }
        foreach (self::LIMITS as $path => $limit) {
            if ($request->is("api/service/trading/{$path}")) {
                return $limit;
            }
        }

        return null;
    }
}
