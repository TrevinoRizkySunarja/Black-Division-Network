<?php

use App\Http\Middleware\BodySize;
use App\Http\Middleware\SecurityHeaders;
use App\Services\Approvals\ActionNotPending;
use App\Services\Departments\EditConflict;
use App\Services\Teams\TeamRunConflict;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\ValidatePostSize;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->replace(ValidatePostSize::class, BodySize::class);
        $middleware->append(SecurityHeaders::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // A double approval is expected (phone and portal): the 409 is the answer, not an error to log.
        $exceptions->dontReport([ActionNotPending::class, TeamRunConflict::class, EditConflict::class]);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
