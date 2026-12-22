<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use Illuminate\Http\JsonResponse;

/** The agents service reads this every minute and skips agents that are switched off. */
class AgentRegistryController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'data' => Agent::orderBy('id')->get(['key', 'status', 'enabled'])->map(fn (Agent $agent) => [
                'key' => $agent->key,
                'slug' => $agent->slug(),
                'enabled' => $agent->enabled,
                'status' => $agent->status,
            ])->values(),
        ]);
    }
}
