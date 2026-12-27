<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\CandleStat;
use App\Models\TradingJob;
use App\Rules\PlainText;
use App\Services\Trading\TradingJobs;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Trials and tests on old prices, and what the candle patterns did. View reads, edit starts. */
class TradingJobController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $kind = $request->validate(['kind' => ['nullable', Rule::in([...TradingJob::KINDS, TradingJob::ROUND])]])['kind'] ?? null;
        // Without the result: twenty of those are megabytes.
        $page = TradingJob::with('creator:id,name')->select(['id', 'uuid', 'kind', 'title', 'input', 'status', 'progress', 'error', 'created_by', 'created_at', 'finished_at'])
            ->when($kind, fn ($q) => $q->where('kind', $kind))->latest('id')->paginate(20)->withQueryString();
        $page->getCollection()->transform(fn (TradingJob $job) => $job->toListArray());

        return response()->json($page);
    }

    /** Looked up here and not in the route, so who has no level gets 403 for every address. */
    public function show(string $uuid): JsonResponse
    {
        return response()->json(['data' => TradingJob::where('uuid', $uuid)->firstOrFail()->toDetailArray()]);
    }

    public function store(Request $request, TradingJobs $jobs): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(TradingJob::KINDS)],
            'title' => ['required', 'string', 'max:160', new PlainText],
            'input' => ['required', 'array'],
        ]);

        return response()->json(['data' => $jobs->start($data['kind'], $data['title'], $request->input('input'), $request->user())->toDetailArray()], 201);
    }

    public function candles(): JsonResponse
    {
        $stats = CandleStat::orderBy('id')->get();

        return response()->json([
            'made_at' => $stats->first()?->made_at->toJSON(),
            'disclaimer' => TradingController::DISCLAIMER,
            'results' => $stats->pluck('stat')->all(),
        ]);
    }
}
