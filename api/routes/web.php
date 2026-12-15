<?php

use App\Http\Controllers\Auth\SessionController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['name' => config('app.name'), 'status' => 'ok']));

// Cookie-session auth for the React portal (Sanctum SPA).
Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:login');
Route::post('/logout', [SessionController::class, 'destroy'])->middleware('auth:web');
