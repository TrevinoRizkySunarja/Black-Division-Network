<?php

use App\Models\Action;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\BoardItem;
use App\Models\Client;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\Department;
use App\Models\DepartmentPage;
use App\Models\KnowledgeEntry;
use App\Models\LabResult;
use App\Models\PaperPosition;
use App\Models\Report;
use App\Models\TeamRun;
use App\Models\TradingJob;
use App\Models\User;
use App\Services\Company\CompanySync;
use App\Services\Trading\Ledger;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

/*
 * Every route of the app has a place here. A new one that is missing makes "every route is classified" fail, so nobody
 * can forget to think about who may see it.
 *
 * public        no login
 * service       the agents service, with its own secret
 * company       about the company: by role, and the answer holds nothing about a department
 * filtered      open to every role, but what is about a department is left out
 * view/edit/lead  inside a department: 403 without that level
 * role:<gate>   needs an ability of the role
 */
const ROUTES = [
    'GET /' => 'public', 'GET up' => 'public', 'GET sanctum/csrf-cookie' => 'public', 'POST login' => 'public',
    'GET storage/{path}' => 'public', 'PUT storage/{path}' => 'public', // Laravel's own, only with a signed link; we never make one
    'GET api/widget/config' => 'public', 'POST api/contact' => 'public', 'POST api/chat' => 'public',
    'POST api/chat/{conversation}/contact' => 'public', 'GET api/chat/{conversation}/messages' => 'public',
    'GET api/public/document' => 'public', 'GET api/public/document/pdf' => 'public', 'POST api/public/document/agree' => 'public',
    'GET api/public/departments/{department}/page' => 'public', 'POST api/auth/token' => 'public',

    'GET api/service/knowledge' => 'service', 'GET api/service/events' => 'service', 'POST api/service/events' => 'service',
    'GET api/service/conversations/{conversation}' => 'service', 'POST api/service/actions' => 'service',
    'GET api/service/trading/state' => 'service', 'POST api/service/trading/positions' => 'service',
    'PATCH api/service/trading/positions/{id}' => 'service', 'POST api/service/trading/equity' => 'service',
    'POST api/service/trading/halt' => 'service', 'POST api/service/trading/snapshot' => 'service',
    'PUT api/service/trading/lab' => 'service', 'GET api/service/agents' => 'service',
    'GET api/service/trading/pilot' => 'service', 'PUT api/service/trading/pilot' => 'service',
    'PUT api/service/trading/jobs/{uuid}' => 'service', 'PUT api/service/trading/candle-stats' => 'service',
    'PUT api/service/team-runs/{run}' => 'service', 'PUT api/service/team-runs/{run}/steps/{position}' => 'service',

    'POST logout' => 'company', 'DELETE api/auth/token' => 'company', 'GET api/me' => 'company',
    'GET api/conversations' => 'company', 'GET api/conversations/{conversation}' => 'company',
    'GET api/contact-submissions' => 'company', 'GET api/forms' => 'company', 'GET api/forms/{id}' => 'company',
    'GET api/actions' => 'company', 'GET api/stats' => 'company', 'GET api/prices' => 'company',
    'GET api/documents' => 'company', 'GET api/documents/{document}' => 'company', 'GET api/documents/{document}/pdf' => 'company',

    'GET api/company' => 'filtered', 'GET api/events' => 'filtered', 'GET api/knowledge' => 'filtered',
    'GET api/team-runs' => 'filtered', 'GET api/reports' => 'filtered', 'GET api/reports/{date}' => 'filtered',

    'GET api/departments/{department}' => 'view', 'GET api/departments/{department}/items' => 'view',
    'GET api/departments/{department}/items/{item}/file' => 'view', 'GET api/departments/{department}/page' => 'view',
    'GET api/agents/{agent}' => 'view', 'GET api/team-runs/{run}' => 'view',
    'GET api/trading' => 'view', 'GET api/trading/lab' => 'view', 'GET api/trading/lab/{result}' => 'view',
    'GET api/trading/pilot' => 'view', 'GET api/trading/jobs' => 'view', 'GET api/trading/jobs/{uuid}' => 'view',
    'GET api/trading/candle-stats' => 'view', 'GET api/trading/library/{name}' => 'view', 'GET api/trading/assignments' => 'view',

    'POST api/departments/{department}/items' => 'edit', 'PATCH api/departments/{department}/items/{item}' => 'edit',
    'DELETE api/departments/{department}/items/{item}' => 'edit', 'POST api/departments/{department}/items/{item}/restore' => 'edit',
    'PUT api/departments/{department}/page' => 'edit', 'POST api/team-runs' => 'edit',
    'POST api/trading/jobs' => 'edit', 'PUT api/trading/assignments/{key}' => 'edit',
    // With a department in the body or on the entry; general knowledge needs manage-knowledge (KnowledgeDepartmentTest).
    'POST api/knowledge' => 'edit', 'PUT api/knowledge/{knowledge}' => 'edit', 'DELETE api/knowledge/{knowledge}' => 'edit',

    'PUT api/departments/{department}/handbook' => 'lead', 'POST api/departments/{department}/page/publish' => 'lead',
    'POST api/departments/{department}/page/revert' => 'lead',
    'POST api/team-runs/{run}/approve' => 'lead', 'POST api/team-runs/{run}/reject' => 'lead',
    'PUT api/trading/pilot' => 'lead', 'POST api/trading/pilot/start' => 'lead', 'POST api/trading/pilot/stop' => 'lead',
    'POST api/trading/pilot/reset' => 'lead', 'POST api/trading/pilot/changes/{id}' => 'lead',

    'GET api/departments/{department}/access' => 'role:hand-out-levels', 'PUT api/departments/{department}/access/{user}' => 'role:hand-out-levels',
    'PATCH api/agents/{agent}' => 'role:manage-agents', 'POST api/trading/reset' => 'role:manage-agents',
    'GET api/forms/assignees' => 'role:manage-forms', 'PATCH api/forms/{id}' => 'role:manage-forms',
    'POST api/actions/{action}/approve' => 'role:approve-actions', 'POST api/actions/{action}/reject' => 'role:approve-actions',
    'POST api/reports/generate' => 'role:generate-reports', 'GET api/exports/{type}' => 'role:export-data',
    'PUT api/prices/{key}' => 'role:send-documents', 'GET api/clients' => 'role:send-documents', 'POST api/clients' => 'role:send-documents',
    'PUT api/clients/{client}' => 'role:send-documents', 'POST api/clients/{client}/proposals' => 'role:send-documents',
    'POST api/documents/{document}/versions' => 'role:send-documents', 'POST api/documents/{document}/send' => 'role:send-documents',
    'POST api/documents/{document}/link' => 'role:send-documents', 'PUT api/documents/{document}/kickoff' => 'role:send-documents',
    'POST api/documents/{document}/withdraw' => 'role:send-documents',
    'GET api/users' => 'role:manage-users', 'POST api/users' => 'role:manage-users', 'PATCH api/users/{user}' => 'role:manage-users',
    'DELETE api/users/{user}' => 'role:manage-users',
];

/** A query that asks for more than its route: the same address, another level. */
const QUERIES = ['GET api/departments/{department}/items?deleted=1' => 'edit'];

const LOCKABLE = ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'];

/** @return array<string, Illuminate\Routing\Route> "GET api/me" => route */
function appRoutes(): array
{
    $routes = [];
    foreach (Route::getRoutes() as $route) {
        foreach (array_diff($route->methods(), ['HEAD']) as $method) {
            $routes["{$method} {$route->uri()}"] = $route;
        }
    }

    return $routes;
}

/** Always about trading: its address does not say which department. */
function onlyTrading(string $name): bool
{
    return str_contains($name, ' api/trading');
}

function routesOf(string ...$kinds): array
{
    return array_keys(array_filter(ROUTES + QUERIES, fn (string $kind) => in_array($kind, $kinds, true) || in_array(strstr($kind, ':', true), $kinds, true)));
}

/** Something in every department that nobody else may read, all of it with the mark GEHEIM-<key>. */
function secrets(): array
{
    Mail::fake();
    Http::fake();
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
    $owner = User::factory()->create(['role' => 'owner']);
    $places = [];

    foreach (Department::all() as $department) {
        $key = $department->key;
        $mark = "GEHEIM-{$key}";
        $department->forceFill(['mission' => $mark, 'handbook' => $mark, 'handbook_updated_at' => now()])->save();
        $agent = $department->agents()->first();
        Agent::whereKey($agent->id)->update(['job' => $mark, 'workflow' => $mark, 'enabled' => false]);
        $run = TeamRun::create(['uuid' => (string) Str::uuid(), 'department' => $key, 'title' => $mark, 'brief' => $mark, 'status' => 'review', 'heard_at' => now()]);
        $run->forceFill(['result' => $mark])->save();
        AgentEvent::record($agent->slug(), 'team.step', $mark, ['tekst' => $mark]);
        AgentEvent::record('owner', 'board.added', $mark, ['department' => $key]);
        $entry = KnowledgeEntry::create(['title' => $mark, 'body' => $mark, 'category' => 'faq', 'department' => $key]);
        $item = BoardItem::create(['department' => $key, 'kind' => 'note', 'title' => $mark, 'body' => $mark]);
        (new DepartmentPage)->forceFill(['department' => $key, 'draft' => ['line' => $mark]])->save();
        $places[$key] = ['department' => $key, 'agent' => $agent->key, 'run' => $run->uuid, 'knowledge' => $entry->id, 'item' => $item->id, 'user' => $owner->id, 'result' => 'x'];
    }
    (new LabResult)->forceFill(['key' => 'x', 'made_at' => now(), 'summary' => ['params' => [], 'name' => 'GEHEIM-trading', 'verdict' => 'none'], 'series' => []])->save();
    $job = (new TradingJob)->forceFill(['uuid' => (string) Str::uuid(), 'kind' => 'trial', 'title' => 'GEHEIM-trading', 'input' => [], 'status' => 'queued', 'heard_at' => now()]);
    $job->save();
    $places = array_map(fn (array $place) => $place + ['uuid' => $job->uuid, 'name' => 'basics', 'key' => 'risico-1'], $places);
    AgentEvent::record('pilot', 'trading.pilot_review', 'GEHEIM-trading');
    app(Ledger::class)->account();
    app(Ledger::class)->open(['agent' => 'entry', 'pair' => 'BTC/EUR', 'side' => 'long', 'size' => '1', 'entry_price' => '100', 'stop_price' => '90', 'fee' => '0.1', 'reason' => 'GEHEIM-trading']);

    // The report as Laravel builds it: with the desk, the runs and the agents that are off.
    Http::fake(['*/v1/report' => Http::response(['markdown' => '# Rapport'])]);
    test()->actingAs($owner, 'sanctum')->postJson('/api/reports/generate')->assertOk();

    $conversation = Conversation::create(['session_id' => 'session-routes-00001', 'status' => 'handoff']);
    $form = ContactSubmission::create(['name' => 'A', 'email' => 'a@example.test', 'message' => 'm', 'consent_at' => now()]);
    Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'commander', 'payload' => ['title' => 't']]);

    return [$places, ['conversation' => $conversation->id, 'id' => $form->id, 'date' => Report::sole()->date->toDateString()]];
}

/** Fills in the address and calls it, with a body that names the department where the route needs one. */
function callRoute(string $name, array $parameters)
{
    [$method, $uri] = explode(' ', $name, 2);
    $path = preg_replace_callback('/\{(\w+)\}/', fn ($m) => $parameters[$m[1]] ?? '1', $uri);
    $department = $parameters['department'] ?? null;
    $body = match ($name) {
        'POST api/team-runs' => ['department' => $department, 'title' => 't', 'brief' => 'b'],
        'POST api/knowledge' => ['department' => $department, 'title' => 't', 'body' => 'b', 'category' => 'faq'],
        'PUT api/knowledge/{knowledge}' => ['title' => 't', 'body' => 'b', 'category' => 'faq'],
        default => [],
    };

    return test()->json($method, "/{$path}", $body);
}

it('every route is classified', function () {
    expect(array_diff(array_keys(appRoutes()), array_keys(ROUTES)))->toBe([], 'add the new route to ROUTES and decide who may see it')
        ->and(array_diff(array_keys(ROUTES), array_keys(appRoutes())))->toBe([], 'this route is gone, remove it from ROUTES')
        ->and(array_diff(array_map(fn (string $name) => strstr($name, '?', true), array_keys(QUERIES)), array_keys(ROUTES)))->toBe([]);
});

it('every route without a login is public on purpose', function () {
    foreach (appRoutes() as $name => $route) {
        $middleware = implode(' ', $route->gatherMiddleware());
        expect(str_contains($middleware, 'auth:'))->toBe(! in_array(ROUTES[$name], ['public', 'service'], true), $name)
            ->and(str_contains($middleware, 'ServiceToken'))->toBe(ROUTES[$name] === 'service', $name);
    }
});

it('without a department every route inside one is closed', function (string $role) {
    [$places] = secrets();
    $this->withoutMiddleware(ThrottleRequests::class);
    $this->actingAs(User::factory()->create(['role' => $role]), 'sanctum');

    foreach (routesOf('view', 'edit', 'lead') as $name) {
        foreach (onlyTrading($name) ? ['trading'] : array_keys($places) as $key) {
            expect(callRoute($name, $places[$key])->getStatusCode())->toBe(403, "{$role}, {$name}, {$key}");
        }
    }
    expect(BoardItem::count())->toBe(9)->and(KnowledgeEntry::whereNotNull('department')->count())->toBe(9)
        ->and(TeamRun::where('status', 'review')->count())->toBe(9);
})->with(['viewer', 'manager']);

it('a level opens exactly its own routes, only in its own department', function (string $level, array $open) {
    [$places] = secrets();
    $this->withoutMiddleware(ThrottleRequests::class);
    $this->actingAs(withLevels(User::factory()->create(['role' => 'viewer']), ['ads' => $level]), 'sanctum');

    foreach (routesOf('view', 'edit', 'lead') as $name) {
        if (onlyTrading($name)) {
            expect(callRoute($name, $places['trading'])->getStatusCode())->toBe(403, "{$level} at ads: {$name}");
        } else {
            $allowed = callRoute($name, $places['ads'])->getStatusCode() !== 403;
            expect($allowed)->toBe(in_array((ROUTES + QUERIES)[$name], $open, true), "{$level}: {$name}")
                ->and(callRoute($name, $places['books'])->getStatusCode())->toBe(403, "{$level} elsewhere: {$name}");
        }
    }
})->with([['view', ['view']], ['edit', ['view', 'edit']], ['lead', ['view', 'edit', 'lead']]]);

it('a level on trading opens exactly its own routes there', function (string $level, array $open) {
    [$places] = secrets();
    $this->withoutMiddleware(ThrottleRequests::class);
    $this->actingAs(withLevels(User::factory()->create(['role' => 'viewer']), ['trading' => $level]), 'sanctum');

    foreach (array_filter(routesOf('view', 'edit', 'lead'), onlyTrading(...)) as $name) {
        expect(callRoute($name, $places['trading'])->getStatusCode() !== 403)->toBe(in_array(ROUTES[$name], $open, true), "{$level}: {$name}");
    }
})->with([['view', ['view']], ['edit', ['view', 'edit']], ['lead', ['view', 'edit', 'lead']]]);

it('routes for a role stay closed, however many departments somebody leads', function () {
    [$places, $company] = secrets();
    $this->withoutMiddleware(ThrottleRequests::class);
    $this->actingAs(withLevels(User::factory()->create(['role' => 'viewer']), 'lead'), 'sanctum');
    $client = Client::create(['company' => 'A', 'contact_name' => 'A', 'email' => 'a@example.test']);

    foreach (routesOf('role') as $name) {
        if (! str_contains($name, '{document}')) { // needs a sent proposal; covered by DocumentTest
            expect(callRoute($name, ['client' => $client->id, 'action' => Action::sole()->id, 'type' => 'forms'] + $company + $places['ads'])->getStatusCode())->toBe(403, $name);
        }
    }
});

it('nothing a person may open tells anything about a locked department', function (array $levels) {
    [, $company] = secrets();
    $this->actingAs(withLevels(User::factory()->create(['role' => 'manager']), $levels), 'sanctum');
    expect(PaperPosition::count())->toBe(1);

    $seen = '';
    foreach (routesOf('company', 'filtered', 'public') as $name) {
        if (str_starts_with($name, 'GET api/') && ! str_contains($name, '{document}') && ! str_contains($name, 'api/public') && ! str_contains($name, 'widget') && ! str_contains($name, 'api/chat')) {
            $body = callRoute($name, $company)->assertOk()->getContent();
            $seen .= $body;
            foreach (array_diff(LOCKABLE, array_keys($levels)) as $key) {
                expect(str_contains($body, "GEHEIM-{$key}"))->toBeFalse("{$name} tells about {$key}");
            }
            if (! isset($levels['trading'])) {
                expect($body)->not->toContain('Equity')->not->toContain('BTC/EUR');
            }
            // The report names departments; without all nine those parts are gone.
            expect($body)->not->toContain('Uitgeschakeld')->not->toContain('Concept wacht op goedkeuring');
        }
    }
    foreach (array_keys($levels) as $key) {
        expect($seen)->toContain("GEHEIM-{$key}");
    }
})->with([[[]], [['ads' => 'lead']], [['trading' => 'view', 'books' => 'edit']]]);

it('the marks are there for the owner, so the test above can fail', function () {
    [, $company] = secrets();
    foreach (['GET api/company', 'GET api/events', 'GET api/team-runs'] as $name) {
        foreach (LOCKABLE as $key) {
            expect(str_contains(callRoute($name, $company)->assertOk()->getContent(), "GEHEIM-{$key}"))->toBeTrue("{$name}, {$key}");
        }
    }
    expect(callRoute('GET api/reports/{date}', $company)->getContent())->toContain('Equity')->toContain('Uitgeschakeld')->toContain('Concept wacht op goedkeuring');
});
