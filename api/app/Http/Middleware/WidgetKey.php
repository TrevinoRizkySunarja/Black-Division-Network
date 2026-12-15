<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Public widget endpoints must carry the install's widget key (query or body "key"). */
class WidgetKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('blackdivision.widget_key');
        $given = (string) $request->input('key', '');

        if ($expected === '' || ! hash_equals($expected, $given)) {
            return response()->json(['message' => 'invalid widget key'], 403);
        }

        return $next($request);
    }
}
