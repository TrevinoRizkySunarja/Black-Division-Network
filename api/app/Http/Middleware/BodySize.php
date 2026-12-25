<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Middleware\ValidatePostSize;

/**
 * Laravel's body limit is PHP's post_max_size, often 2 MB. The strategy lab sends its whole set at once, which is
 * more, so that one call may be larger, and only with the service token. (PHP itself applies post_max_size to POST
 * forms, not to a PUT with JSON.)
 */
class BodySize extends ValidatePostSize
{
    public const LAB_MAX = 8 * 1024 * 1024;

    public function handle($request, Closure $next)
    {
        $token = (string) config('blackdivision.service_token');
        $isLab = $request->isMethod('PUT') && $request->is('api/service/trading/lab')
            && $token !== '' && hash_equals($token, (string) $request->header('X-Service-Token', ''));
        if (! $isLab) {
            return parent::handle($request, $next);
        }
        if ((int) $request->server('CONTENT_LENGTH') > self::LAB_MAX) {
            throw new PostTooLargeException('The set is larger than 8 MB.');
        }

        return $next($request);
    }
}
