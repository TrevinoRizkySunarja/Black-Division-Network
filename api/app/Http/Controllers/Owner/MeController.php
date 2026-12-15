<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MeController extends Controller
{
    /** The signed-in user plus what they may do, so the portal and app can hide what is not allowed. */
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json($user->only(['id', 'name', 'email', 'role']) + ['abilities' => $user->abilities()]);
    }
}
