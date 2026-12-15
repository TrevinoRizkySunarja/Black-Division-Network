<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\AgentEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class EventController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['since' => ['nullable', 'date'], 'type' => ['nullable', 'string', 'max:100']]);

        $events = AgentEvent::query()
            ->when($request->query('since'), fn ($q, $since) => $q->where('created_at', '>=', Carbon::parse($since)))
            ->when($request->query('type'), fn ($q, $type) => $q->where('type', $type))
            ->orderBy('id')
            ->limit(1000)
            ->get(['id', 'agent', 'type', 'summary', 'payload', 'created_at']);

        return response()->json(['data' => $events]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'agent' => ['required', 'string', 'max:50'],
            'type' => ['required', 'string', 'max:100'],
            'summary' => ['required', 'string', 'max:500'],
            'payload' => ['nullable', 'array'],
        ]);

        AgentEvent::record($data['agent'], $data['type'], $data['summary'], $data['payload'] ?? null);

        return response()->json(['ok' => true], 201);
    }
}
