<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\TradingJob;
use App\Services\Trading\CandleStats;
use App\Services\Trading\Pilot;
use App\Services\Trading\TradingJobs;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use stdClass;

/** The pilot, its jobs and the candle counts, as the agents service sees them. Fake money only. */
class PilotController extends Controller
{
    public function show(Pilot $pilot): JsonResponse
    {
        return response()->json($pilot->work(), options: JSON_PRESERVE_ZERO_FRACTION);
    }

    public function update(Request $request, Pilot $pilot): JsonResponse
    {
        $body = $this->body($request, ['revision', 'state', 'report']);
        foreach (['revision' => is_int($body->revision ?? null), 'state' => ($body->state ?? null) instanceof stdClass, 'report' => ($body->report ?? null) instanceof stdClass] as $field => $ok) {
            $this->need($ok, $field, $field === 'revision' ? 'must be a whole number' : 'must be an object');
        }

        return response()->json(['revision' => $pilot->report($body)]);
    }

    public function job(Request $request, TradingJobs $jobs, string $uuid): JsonResponse
    {
        $job = TradingJob::where('uuid', $uuid)->firstOrFail();
        $body = $this->body($request, ['status', 'progress', 'result', 'error']);
        $status = $body->status ?? null;
        $progress = $body->progress ?? null;
        $result = $body->result ?? null;
        $error = $body->error ?? null;
        $this->need(in_array($status, ['running', 'done', 'failed'], true), 'status', 'must be running, done or failed');
        $this->need($progress === null || ((is_int($progress) || is_float($progress)) && $progress >= 0 && $progress <= 1), 'progress', 'must be a number from 0 to 1');
        $this->need($result === null || $result instanceof stdClass, 'result', 'must be an object');
        $this->need($status !== 'done' || $result !== null, 'result', 'is needed when a job is done');
        $this->need($error === null || (is_string($error) && mb_strlen($error) <= 2000), 'error', 'must be a text of at most 2000 characters');
        $job = $jobs->report($job, $status, $progress === null ? null : (float) $progress, $result, $error);

        return response()->json(['data' => ['uuid' => $job->uuid, 'status' => $job->status, 'progress' => $job->progress]]);
    }

    public function candles(Request $request, CandleStats $stats): JsonResponse
    {
        return response()->json(['data' => ['results' => $stats->replace($request->json()->all())]]);
    }

    /** The body as objects, straight from what was sent: nothing trimmed, and {} is not []. */
    private function body(Request $request, array $fields): stdClass
    {
        $body = json_decode($request->getContent());
        $this->need($body instanceof stdClass, 'body', 'must be a JSON object');
        foreach (array_diff(array_keys(get_object_vars($body)), $fields) as $field) {
            $this->need(false, (string) $field, 'is not part of the contract');
        }

        return $body;
    }

    private function need(bool $ok, string $field, string $problem): void
    {
        if (! $ok) {
            throw ValidationException::withMessages([$field => "{$field} {$problem}."]);
        }
    }
}
