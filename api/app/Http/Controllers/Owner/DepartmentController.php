<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\Department;
use Illuminate\Http\JsonResponse;

/** One department with its agents. Workflows are left out of the list (GET /api/agents/{key} has them). */
class DepartmentController extends Controller
{
    public function show(Department $department): JsonResponse
    {
        return response()->json([
            'department' => $department->only(['key', 'name', 'mission']),
            'agents' => $department->agents()->get()->map(fn (Agent $agent) => $agent->toListArray())->values(),
        ]);
    }
}
