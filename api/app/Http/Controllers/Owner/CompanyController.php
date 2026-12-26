<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Action;
use App\Models\Agent;
use App\Models\CompanyTool;
use App\Models\Department;
use App\Models\KnowledgeEntry;
use App\Services\Departments\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The Bedrijf map: tools, the Claude tile, departments with counts, and the general knowledge base. A department
 * without a level shows its name and colour only, and is not in the numbers of the Claude tile either.
 */
class CompanyController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $levels = Access::levels($request->user());
        $agents = Agent::whereHas('department', fn ($q) => $q->whereIn('key', array_keys($levels)))->get(['id', 'department_id', 'key', 'status', 'enabled']);

        // Pending approvals belong to the department of the agent whose slug proposed them (spec decision 4).
        $pendingBySlug = Action::where('status', 'pending')
            ->selectRaw('proposed_by, count(*) as total')
            ->groupBy('proposed_by')
            ->pluck('total', 'proposed_by');

        $departments = Department::orderBy('sort')->orderBy('id')->get()->map(function (Department $department) use ($agents, $pendingBySlug, $levels) {
            $access = $levels[$department->key] ?? null;
            if ($access === null) {
                return $department->only(['key', 'name', 'accent', 'for_sale']) + ['access' => null];
            }

            $own = $agents->where('department_id', $department->id);
            $status = array_fill_keys(Agent::STATUSES, 0);
            foreach ($own as $agent) {
                $status[$agent->status] = ($status[$agent->status] ?? 0) + 1;
            }

            return [
                'key' => $department->key,
                'name' => $department->name,
                'mission' => $department->mission,
                'accent' => $department->accent,
                'for_sale' => $department->for_sale,
                'total' => $own->count(),
                'enabled' => $own->where('enabled', true)->count(),
                'status' => $status,
                'pending_approvals' => (int) $own->sum(fn (Agent $agent) => (int) ($pendingBySlug[$agent->slug()] ?? 0)),
                'access' => $access,
            ];
        })->values();

        $knowledge = array_fill_keys(KnowledgeEntry::CATEGORIES, 0);
        $counts = KnowledgeEntry::where('is_active', true)->whereNull('department')
            ->selectRaw('category, count(*) as total')
            ->groupBy('category')
            ->pluck('total', 'category');
        foreach ($counts as $category => $total) {
            if (array_key_exists($category, $knowledge)) {
                $knowledge[$category] = (int) $total;
            }
        }

        return response()->json([
            'tools' => CompanyTool::orderBy('sort')->orderBy('id')->get(['key', 'name', 'status', 'note']),
            'claude' => [
                'agents_total' => $agents->count(),
                'agents_enabled' => $agents->where('enabled', true)->count(),
                'agents_running' => $agents->where('enabled', true)->where('status', 'running')->count(),
            ],
            'departments' => $departments,
            'knowledge' => $knowledge,
        ]);
    }
}
