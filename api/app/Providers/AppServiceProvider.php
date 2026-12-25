<?php

namespace App\Providers;

use App\Models\User;
use App\Support\SecretsCheck;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        SecretsCheck::assertSafe($this->app->environment(), [
            'BD_SERVICE_TOKEN' => config('blackdivision.service_token'),
            'BD_WIDGET_KEY' => config('blackdivision.widget_key'),
        ]);

        // `artisan serve` starts PHP without the temp folder of Windows, and a body over 2 MB (the strategy lab) is
        // then lost without an error.
        array_push(ServeCommand::$passthroughVariables, 'TEMP', 'TMP');

        // Public endpoints: limit abuse and LLM cost per visitor IP.
        RateLimiter::for('chat', fn (Request $request) => Limit::perMinute(20)->by($request->ip()));
        RateLimiter::for('contact', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('documents', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('exports', fn (Request $request) => Limit::perMinute(10)->by((string) $request->user()?->id ?: $request->ip()));

        // Role-based access control (OWASP A01): one Gate per ability, see User::ABILITIES.
        foreach (['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'manage-users', 'export-data', 'manage-agents', 'send-documents', 'run-teams'] as $ability) {
            Gate::define($ability, fn (User $user) => in_array($ability, $user->abilities(), true));
        }
    }
}
