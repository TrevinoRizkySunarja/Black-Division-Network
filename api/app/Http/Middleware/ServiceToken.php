<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Protects the endpoints the agent service calls, with a shared secret. */
class ServiceToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('blackdivision.service_token');
        $given = (string) $request->header('X-Service-Token', '');

        if ($expected === '' || ! hash_equals($expected, $given)) {
            return response()->json(['message' => 'invalid service token'], 401);
        }

        return $next($request);
    }
}
