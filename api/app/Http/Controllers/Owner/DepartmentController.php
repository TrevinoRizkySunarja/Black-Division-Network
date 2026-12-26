<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\BoardItem;
use App\Models\Department;
use App\Models\KnowledgeEntry;
use App\Models\TeamRun;
use App\Rules\PlainText;
use App\Services\Departments\Access;
use App\Services\Departments\Handbook;
use App\Services\Departments\SiteText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** One department: its agents (without workflows, GET /api/agents/{key} has them), its handbook and what waits there. */
class DepartmentController extends Controller
{
    public function __construct(private readonly Handbook $handbooks) {}

    public function show(Request $request, Department $department, SiteText $texts): JsonResponse
    {
        $board = BoardItem::where('department', $department->key);

        return response()->json([
            'department' => $department->only(['key', 'name', 'mission']),
            'agents' => $department->agents()->get()->map(fn (Agent $agent) => $agent->toListArray())->values(),
            'access' => Access::level($request->user(), $department->key),
            'handbook' => $this->handbooks->read($department),
            'counts' => [
                'board' => (clone $board)->count(),
                'files' => (clone $board)->where('kind', 'file')->count(),
                'knowledge' => KnowledgeEntry::where('department', $department->key)->count(),
                'runs_review' => TeamRun::where('department', $department->key)->where('status', 'review')->count(),
            ],
            'page' => $texts->summary($department),
        ]);
    }

    /** Send the `updated_at` you started from along, and a save of somebody else in between gives 409. */
    public function handbook(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:'.Handbook::MAX, new PlainText(lines: true)],
            'updated_at' => ['sometimes', 'nullable', 'date'],
        ]);

        return response()->json(['handbook' => $this->handbooks->write(
            $department, $data['body'], array_key_exists('updated_at', $data), $data['updated_at'] ?? null, $request->user())]);
    }
}
