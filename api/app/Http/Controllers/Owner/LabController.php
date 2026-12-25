<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\LabResult;
use Illuminate\Http\JsonResponse;

/** The strategy lab: what a rule would have done on paper, with the evidence and always with the disclaimer. */
class LabController extends Controller
{
    public function index(): JsonResponse
    {
        $results = LabResult::orderBy('id')->get(['id', 'made_at', 'summary']);

        return response()->json([
            'made_at' => $results->first()?->made_at->toJSON(),
            'disclaimer' => TradingController::DISCLAIMER,
            'results' => $results->map(fn (LabResult $r) => $this->summary($r))->all(),
        ]);
    }

    public function show(LabResult $result): JsonResponse
    {
        return response()->json($this->summary($result) + $result->series + [
            'made_at' => $result->made_at->toJSON(),
            'disclaimer' => TradingController::DISCLAIMER,
        ]);
    }

    private function summary(LabResult $result): array
    {
        // An empty list of parameters stays an object in JSON.
        return ['params' => (object) $result->summary['params']] + $result->summary;
    }
}
