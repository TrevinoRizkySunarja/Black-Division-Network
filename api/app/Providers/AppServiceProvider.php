<?php

namespace App\Providers;

use App\Models\User;
use App\Services\Departments\Access;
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

        // PHP takes files up to 2 MB unless it is told otherwise; the board allows 8. A real web server reads
        // public/.user.ini or its own php.ini (docs/otap.md), `artisan serve` gets the same numbers from php/uploads.ini.
        if ($this->app->runningInConsole() && ($_SERVER['argv'][1] ?? null) === 'serve') {
            $_ENV['PHP_INI_SCAN_DIR'] = getenv('PHP_INI_SCAN_DIR').PATH_SEPARATOR.base_path('php');
        }

        // Public endpoints: limit abuse and LLM cost per visitor IP.
        RateLimiter::for('chat', fn (Request $request) => Limit::perMinute(20)->by($request->ip()));
        RateLimiter::for('contact', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('documents', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('exports', fn (Request $request) => Limit::perMinute(10)->by((string) $request->user()?->id ?: $request->ip()));

        RateLimiter::for('site-text', fn (Request $request) => Limit::perMinute(120)->by($request->ip()));
        // Everything somebody can write in a department: board, files, knowledge, site text, handbook, levels.
        RateLimiter::for('department-writes', fn (Request $request) => Limit::perMinute(60)->by((string) $request->user()?->id ?: $request->ip()));

        // Role-based access control (OWASP A01): one Gate per ability, see User::ABILITIES.
        foreach (['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'manage-users', 'export-data', 'manage-agents', 'send-documents', 'run-teams'] as $ability) {
            Gate::define($ability, fn (User $user) => in_array($ability, $user->abilities(), true));
        }

        // Inside a department the level counts, not the role: view-, edit- and lead-department, see Access.
        // Asked with a department, an agent, a team run or a key: can:view-department,run or can:view-department,'trading'.
        foreach (Access::LEVELS as $level) {
            Gate::define("{$level}-department", fn (User $user, mixed $subject = null) => Access::reaches($user, $level, $subject));
        }
        Gate::define('hand-out-levels', fn (User $user) => Access::isFixed($user));
    }
}
