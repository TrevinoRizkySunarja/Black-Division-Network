<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\TeamRun;
use App\Models\TeamStep;
use App\Services\Teams\TeamRuns;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Progress of a team run. Repeating a call is fine; a call about a run that ended gives 409 and changes nothing. */
class TeamRunController extends Controller
{
    private const TEXT_MAX = 100000;

    public function __construct(private readonly TeamRuns $runs) {}

    public function update(Request $request, TeamRun $run): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['running', 'review', 'failed'])],
            'result' => ['nullable', 'required_if:status,review', 'string', 'max:'.self::TEXT_MAX],
            'error' => ['nullable', 'string', 'max:2000'],
        ]);

        return $this->answer($this->runs->report($run, $data['status'], $data['result'] ?? null, $data['error'] ?? null));
    }

    public function step(Request $request, TeamRun $run, int $position): JsonResponse
    {
        $data = $request->validate([
            'role' => ['required', Rule::in([TeamRuns::ORDER[$position]])],
            'agent' => ['required', 'string', 'max:50'],
            'status' => ['required', Rule::in(['running', 'done', 'failed'])],
            'output' => ['nullable', 'required_if:status,done', 'string', 'max:'.self::TEXT_MAX],
            'verdict' => ['nullable', Rule::requiredIf(TeamRuns::ORDER[$position] === 'reflector' && $request->input('status') === 'done'),
                Rule::prohibitedIf(TeamRuns::ORDER[$position] !== 'reflector'), Rule::in(TeamStep::VERDICTS)],
        ]);

        return $this->answer($this->runs->step($run, $position, $data));
    }

    private function answer(TeamRun $run): JsonResponse
    {
        return response()->json(['data' => ['uuid' => $run->uuid, 'status' => $run->status]]);
    }
}
