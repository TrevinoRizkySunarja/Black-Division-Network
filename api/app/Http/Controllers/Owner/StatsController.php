<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Services\Stats\HubStats;
use Illuminate\Http\JsonResponse;

class StatsController extends Controller
{
    public function __invoke(HubStats $stats): JsonResponse
    {
        return response()->json($stats->build());
    }
}
