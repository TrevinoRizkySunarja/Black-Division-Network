<?php

use App\Http\Controllers\Auth;
use App\Http\Controllers\Owner;
use App\Http\Controllers\Public;
use App\Http\Controllers\Service;
use App\Http\Middleware\ServiceToken;
use App\Http\Middleware\WidgetKey;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

// Public: the chat widget and the contact form on the business website.
Route::get('widget/config', Public\WidgetConfigController::class)->middleware(WidgetKey::class);
Route::post('contact', [Public\ContactController::class, 'store'])->middleware('throttle:contact');
Route::middleware([WidgetKey::class, 'throttle:chat'])->group(function () {
    Route::post('chat', [Public\ChatController::class, 'store']);
    Route::post('chat/{conversation}/contact', [Public\ChatController::class, 'contact'])->whereNumber('conversation');
    Route::get('chat/{conversation}/messages', [Public\ChatController::class, 'messages'])->whereNumber('conversation')->withoutMiddleware('throttle:chat')->middleware('throttle:60,1');
});

// A client's own proposal, behind a secret link (the token is a header, so it never lands in a log).
Route::middleware('throttle:documents')->prefix('public/document')->group(function () {
    Route::get('/', [Public\DocumentController::class, 'show']);
    Route::get('pdf', [Public\DocumentController::class, 'pdf']);
    Route::post('agree', [Public\DocumentController::class, 'agree']);
});

// The published site text of a department. Without a session, so the answer sets no cookie and may be cached.
Route::get('public/departments/{department:key}/page', Public\PageController::class)
    ->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)->middleware('throttle:site-text');

// Called by the Python agent service (shared secret header X-Service-Token).
Route::prefix('service')->middleware(ServiceToken::class)->group(function () {
    Route::get('knowledge', [Service\KnowledgeController::class, 'index']);
    Route::get('events', [Service\EventController::class, 'index']);
    Route::post('events', [Service\EventController::class, 'store']);
    Route::get('conversations/{conversation}', [Service\ConversationController::class, 'show']);
    Route::post('actions', [Service\ActionController::class, 'store']);

    // Paper trading ledger (fake money only).
    Route::get('trading/state', [Service\TradingController::class, 'state']);
    Route::post('trading/positions', [Service\TradingController::class, 'open']);
    Route::patch('trading/positions/{id}', [Service\TradingController::class, 'update'])->whereNumber('id');
    Route::post('trading/equity', [Service\TradingController::class, 'equity']);
    Route::post('trading/halt', [Service\TradingController::class, 'halt']);
    Route::post('trading/snapshot', [Service\TradingController::class, 'snapshot']);
    Route::put('trading/lab', Service\LabController::class);
    Route::get('trading/pilot', [Service\PilotController::class, 'show']);
    Route::put('trading/pilot', [Service\PilotController::class, 'update']);
    Route::put('trading/jobs/{uuid}', [Service\PilotController::class, 'job'])->whereUuid('uuid');
    Route::put('trading/candle-stats', [Service\PilotController::class, 'candles']);
    Route::get('agents', Service\AgentRegistryController::class);

    // Team runs: the agents report each step and the end.
    Route::put('team-runs/{run}', [Service\TeamRunController::class, 'update'])->whereUuid('run');
    Route::put('team-runs/{run}/steps/{position}', [Service\TeamRunController::class, 'step'])->whereUuid('run')->where('position', '[1-7]');
});

// Owner: portal (cookie session) and mobile app (bearer token).
Route::post('auth/token', [Auth\TokenController::class, 'store'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::delete('auth/token', [Auth\TokenController::class, 'destroy']);
    Route::get('me', Owner\MeController::class);

    // Company-wide, open to every role (viewer and up). What is about a department is left out of the answer for who
    // has no level there: knowledge, events, reports and company. Every new route needs a place in RouteAccessTest.
    Route::get('knowledge', [Owner\KnowledgeController::class, 'index']);
    Route::get('conversations', [Owner\ConversationController::class, 'index']);
    Route::get('conversations/{conversation}', [Owner\ConversationController::class, 'show']);
    Route::get('contact-submissions', [Owner\ContactSubmissionController::class, 'index']);
    Route::get('forms', [Owner\FormController::class, 'index']);
    Route::get('forms/{id}', [Owner\FormController::class, 'show'])->whereNumber('id');
    Route::get('events', [Owner\EventController::class, 'index']);
    Route::get('actions', [Owner\ActionController::class, 'index']);
    Route::get('stats', Owner\StatsController::class);
    Route::get('reports', [Owner\ReportController::class, 'index']);
    Route::get('reports/{date}', [Owner\ReportController::class, 'show']);
    Route::get('company', Owner\CompanyController::class);
    Route::get('team-runs', [Owner\TeamRunController::class, 'index']);
    Route::get('prices', [Owner\PriceItemController::class, 'index']);
    Route::get('documents', [Owner\DocumentController::class, 'index']);
    Route::get('documents/{document}', [Owner\DocumentController::class, 'show']);
    Route::get('documents/{document}/pdf', [Owner\DocumentController::class, 'pdf']);

    // Inside a department: the level of the person at that department decides (App\Services\Departments\Access).
    Route::middleware("can:view-department,'trading'")->group(function () {
        Route::get('trading', [Owner\TradingController::class, 'show']);
        Route::get('trading/lab', [Owner\LabController::class, 'index']);
        Route::get('trading/lab/{result:key}', [Owner\LabController::class, 'show']);
        Route::get('trading/pilot', [Owner\PilotController::class, 'show']);
        Route::get('trading/jobs', [Owner\TradingJobController::class, 'index']);
        Route::get('trading/jobs/{uuid}', [Owner\TradingJobController::class, 'show']);
        Route::get('trading/candle-stats', [Owner\TradingJobController::class, 'candles']);
        Route::get('trading/library/{name}', [Owner\TradingLibraryController::class, 'show']);
        Route::get('trading/assignments', [Owner\TradingLibraryController::class, 'progress']);
    });
    Route::middleware("can:edit-department,'trading'")->group(function () {
        Route::post('trading/jobs', [Owner\TradingJobController::class, 'store'])->middleware('throttle:20,60,trading-jobs');
        Route::put('trading/assignments/{key}', [Owner\TradingLibraryController::class, 'mark'])->middleware('throttle:department-writes');
    });
    Route::middleware(["can:lead-department,'trading'", 'throttle:department-writes'])->prefix('trading/pilot')->group(function () {
        Route::put('/', [Owner\PilotController::class, 'update']);
        Route::post('start', [Owner\PilotController::class, 'start']);
        Route::post('stop', [Owner\PilotController::class, 'stop']);
        Route::post('reset', [Owner\PilotController::class, 'reset'])->middleware('throttle:6,60,pilot-reset');
        Route::post('changes/{id}', [Owner\PilotController::class, 'decide']);
    });
    Route::get('agents/{agent:key}', [Owner\AgentController::class, 'show'])->middleware('can:view-department,agent');
    Route::get('team-runs/{run}', [Owner\TeamRunController::class, 'show'])->whereUuid('run')->middleware('can:view-department,run');
    // The department is in the body here, so the controller asks for the edit level.
    Route::post('team-runs', [Owner\TeamRunController::class, 'store'])->middleware('throttle:10,60,team-runs');
    Route::middleware('can:lead-department,run')->group(function () {
        Route::post('team-runs/{run}/approve', [Owner\TeamRunController::class, 'approve'])->whereUuid('run');
        Route::post('team-runs/{run}/reject', [Owner\TeamRunController::class, 'reject'])->whereUuid('run');
    });
    Route::prefix('departments/{department:key}')->group(function () {
        Route::middleware('can:view-department,department')->group(function () {
            Route::get('/', [Owner\DepartmentController::class, 'show']);
            Route::get('items', [Owner\BoardController::class, 'index']);
            Route::get('items/{item}/file', [Owner\BoardController::class, 'file'])->whereNumber('item');
            Route::get('page', [Owner\PageController::class, 'show']);
        });
        Route::middleware(['can:edit-department,department', 'throttle:department-writes'])->group(function () {
            Route::post('items', [Owner\BoardController::class, 'store']);
            Route::patch('items/{item}', [Owner\BoardController::class, 'update'])->whereNumber('item');
            Route::delete('items/{item}', [Owner\BoardController::class, 'destroy'])->whereNumber('item');
            Route::post('items/{item}/restore', [Owner\BoardController::class, 'restore'])->whereNumber('item');
            Route::put('page', [Owner\PageController::class, 'update']);
        });
        Route::middleware(['can:lead-department,department', 'throttle:department-writes'])->group(function () {
            Route::put('handbook', [Owner\DepartmentController::class, 'handbook']);
            Route::post('page/publish', [Owner\PageController::class, 'publish']);
            Route::post('page/revert', [Owner\PageController::class, 'revert']);
        });
        Route::middleware('can:hand-out-levels')->group(function () {
            Route::get('access', [Owner\AccessController::class, 'index']);
            Route::put('access/{user}', [Owner\AccessController::class, 'update'])->middleware('throttle:department-writes');
        });
    });
    // General knowledge goes by role, that of a department by level: KnowledgeRequest and KnowledgeController ask.
    Route::middleware('throttle:department-writes')->group(function () {
        Route::post('knowledge', [Owner\KnowledgeController::class, 'store']);
        Route::put('knowledge/{knowledge}', [Owner\KnowledgeController::class, 'update']);
        Route::delete('knowledge/{knowledge}', [Owner\KnowledgeController::class, 'destroy']);
    });

    // Acting for the whole company needs a role with the matching ability (User::ABILITIES).
    Route::middleware('can:manage-forms')->group(function () {
        Route::get('forms/assignees', [Owner\FormController::class, 'assignees']);
        Route::patch('forms/{id}', [Owner\FormController::class, 'update'])->whereNumber('id');
    });
    Route::middleware('can:approve-actions')->group(function () {
        Route::post('actions/{action}/approve', [Owner\ActionController::class, 'approve']);
        Route::post('actions/{action}/reject', [Owner\ActionController::class, 'reject']);
    });
    Route::post('reports/generate', [Owner\ReportController::class, 'generate'])->middleware(['can:generate-reports', 'throttle:6,1']);
    Route::get('exports/{type}', Owner\ExportController::class)->middleware(['can:export-data', 'throttle:exports']);
    Route::patch('agents/{agent:key}', [Owner\AgentController::class, 'update'])->middleware(['can:manage-agents', 'can:view-department,agent']);
    Route::post('trading/reset', [Owner\TradingController::class, 'reset'])->middleware(['can:manage-agents', "can:view-department,'trading'", 'throttle:3,60,trading-reset']);
    // Prices, clients and proposals: what a client gets to see is decided by director and owner.
    Route::middleware('can:send-documents')->group(function () {
        Route::put('prices/{key}', [Owner\PriceItemController::class, 'upsert']);
        Route::get('clients', [Owner\ClientController::class, 'index']);
        Route::post('clients', [Owner\ClientController::class, 'store']);
        Route::put('clients/{client}', [Owner\ClientController::class, 'update']);
        Route::post('clients/{client}/proposals', [Owner\DocumentController::class, 'store']);
        Route::post('documents/{document}/versions', [Owner\DocumentController::class, 'revise']);
        Route::post('documents/{document}/send', [Owner\DocumentController::class, 'send']);
        Route::post('documents/{document}/link', [Owner\DocumentController::class, 'relink']);
        Route::put('documents/{document}/kickoff', [Owner\DocumentController::class, 'kickoff']);
        Route::post('documents/{document}/withdraw', [Owner\DocumentController::class, 'withdraw']);
    });
    Route::middleware('can:manage-users')->group(function () {
        Route::get('users', [Owner\UserController::class, 'index']);
        Route::post('users', [Owner\UserController::class, 'store']);
        Route::patch('users/{user}', [Owner\UserController::class, 'update']);
        Route::delete('users/{user}', [Owner\UserController::class, 'destroy']);
    });
});
