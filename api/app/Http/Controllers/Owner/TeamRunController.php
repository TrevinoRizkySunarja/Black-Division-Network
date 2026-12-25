<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\TeamRun;
use App\Services\Teams\TeamRuns;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Assignments for the teams: everybody reads, run-teams starts one, approve-actions decides about the draft. */
class TeamRunController extends Controller
{
    public function __construct(private readonly TeamRuns $runs) {}

    public function index(Request $request): JsonResponse
    {
        $filter = $request->validate([
            'department' => ['nullable', 'string', 'max:40'],
            'status' => ['nullable', Rule::in(TeamRun::STATUSES)],
        ]);

        $page = TeamRun::query()
            ->when($filter['department'] ?? null, fn ($q, $department) => $q->where('department', $department))
            ->when($filter['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->latest('id')->paginate(20)->withQueryString();
        $page->getCollection()->transform(fn (TeamRun $run) => $run->toListArray());

        return response()->json($page);
    }

    public function show(TeamRun $run): JsonResponse
    {
        return response()->json(['data' => $run->toDetailArray()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'department' => ['required', 'string', 'max:40'],
            'title' => ['required', 'string', 'max:160'],
            'brief' => ['required', 'string', 'max:4000'],
        ]);

        return response()->json(['data' => $this->runs->start($data, $request->user())->toDetailArray()], 201);
    }

    public function approve(Request $request, TeamRun $run): JsonResponse
    {
        return response()->json(['data' => $this->runs->approve($run, $request->user())->toDetailArray()]);
    }

    public function reject(Request $request, TeamRun $run): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);

        return response()->json(['data' => $this->runs->reject($run, $request->user(), $data['reason'])->toDetailArray()]);
    }
}
