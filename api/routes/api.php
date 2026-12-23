<?php

use App\Http\Controllers\Auth;
use App\Http\Controllers\Owner;
use App\Http\Controllers\Public;
use App\Http\Controllers\Service;
use App\Http\Middleware\ServiceToken;
use App\Http\Middleware\WidgetKey;
use Illuminate\Support\Facades\Route;

// Public: the chat widget and the contact form on the business website.
Route::get('widget/config', Public\WidgetConfigController::class)->middleware(WidgetKey::class);
Route::post('contact', [Public\ContactController::class, 'store'])->middleware('throttle:contact');
Route::middleware([WidgetKey::class, 'throttle:chat'])->group(function () {
    Route::post('chat', [Public\ChatController::class, 'store']);
    Route::post('chat/{conversation}/contact', [Public\ChatController::class, 'contact'])->whereNumber('conversation');
    Route::get('chat/{conversation}/messages', [Public\ChatController::class, 'messages'])->whereNumber('conversation')->withoutMiddleware('throttle:chat')->middleware('throttle:60,1');
});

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
    Route::get('agents', Service\AgentRegistryController::class);
});

// Owner: portal (cookie session) and mobile app (bearer token).
Route::post('auth/token', [Auth\TokenController::class, 'store'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::delete('auth/token', [Auth\TokenController::class, 'destroy']);
    Route::get('me', Owner\MeController::class);

    // Reading is open to every role (viewer and up).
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
    Route::get('departments/{department:key}', [Owner\DepartmentController::class, 'show']);
    Route::get('agents/{agent:key}', [Owner\AgentController::class, 'show']);
    Route::get('trading', [Owner\TradingController::class, 'show']);

    // Acting needs a role with the matching ability (User::ABILITIES).
    Route::middleware('can:manage-knowledge')->group(function () {
        Route::post('knowledge', [Owner\KnowledgeController::class, 'store']);
        Route::put('knowledge/{knowledge}', [Owner\KnowledgeController::class, 'update']);
        Route::delete('knowledge/{knowledge}', [Owner\KnowledgeController::class, 'destroy']);
    });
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
    Route::patch('agents/{agent:key}', [Owner\AgentController::class, 'update'])->middleware('can:manage-agents');
    Route::post('trading/reset', [Owner\TradingController::class, 'reset'])->middleware(['can:manage-agents', 'throttle:3,60,trading-reset']);
    Route::middleware('can:manage-users')->group(function () {
        Route::get('users', [Owner\UserController::class, 'index']);
        Route::post('users', [Owner\UserController::class, 'store']);
        Route::patch('users/{user}', [Owner\UserController::class, 'update']);
        Route::delete('users/{user}', [Owner\UserController::class, 'destroy']);
    });
});
