<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Services\Trading\Pilot;
use App\Services\Trading\PilotSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The automatic practice agent. The routes ask for the level on trading: view to read, lead to change. */
class PilotController extends Controller
{
    public function __construct(private readonly Pilot $pilot) {}

    public function show(): JsonResponse
    {
        return response()->json($this->pilot->show());
    }

    public function update(Request $request): JsonResponse
    {
        $seen = $request->validate(['revision' => ['sometimes', 'required', 'integer']])['revision'] ?? null;
        $this->pilot->configure(PilotSettings::check($request->input('settings')), $seen === null ? null : (int) $seen, $request->user());

        return $this->show();
    }

    public function start(Request $request): JsonResponse
    {
        $this->pilot->start($request->user());

        return $this->show();
    }

    public function stop(Request $request): JsonResponse
    {
        $this->pilot->stop($request->user());

        return $this->show();
    }

    public function reset(Request $request): JsonResponse
    {
        $this->pilot->reset($request->user());

        return $this->show();
    }

    public function decide(Request $request, string $id): JsonResponse
    {
        $request->validate(['accept' => ['required', 'boolean']]);
        $this->pilot->decide($id, $request->boolean('accept'), $request->user());

        return $this->show();
    }
}
