<?php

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
});
