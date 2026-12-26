<?php

namespace App\Services\Reports\Sections;

use App\Models\Action;
use App\Models\Agent;
use Carbon\CarbonImmutable;

/** The register: agents switched off, workflows edited in the last 24 hours, approvals waiting per department. */
class CompanySection implements ReportSection
{
    public function title(): string
    {
        return 'Bedrijf';
    }

    public function about(): ?string
    {
        return self::EVERY_DEPARTMENT;
    }

    public function lines(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $agents = Agent::with('department')->get()
            ->sortBy(fn (Agent $a) => [$a->department->sort, $a->sort, $a->id])->values();
        if ($agents->isEmpty()) {
            return [];
        }

        $lines = [];

        $off = $agents->where('enabled', false)->map(fn (Agent $a) => "{$a->name} ({$a->department->name})");
        if ($off->isNotEmpty()) {
            $lines[] = '- Uitgeschakeld: '.$off->implode(', ');
        }

        $edited = $agents->filter(fn (Agent $a) => $a->workflow_edited_at?->between($from, $to) ?? false)->pluck('name');
        if ($edited->isNotEmpty()) {
            $lines[] = '- Workflow aangepast (24 uur): '.$edited->implode(', ');
        }

        // Pending actions belong to the department of the agent whose slug proposed them; "api" and "owner" to none.
        $departmentOf = $agents->mapWithKeys(fn (Agent $a) => [$a->slug() => $a->department]);
        $pending = Action::where('status', 'pending')->whereIn('proposed_by', $departmentOf->keys()->all())
            ->get(['proposed_by'])->countBy('proposed_by');
        $perDepartment = [];
        foreach ($pending as $slug => $count) {
            $department = $departmentOf[$slug];
            $perDepartment[$department->id] ??= ['sort' => $department->sort, 'name' => $department->name, 'count' => 0];
            $perDepartment[$department->id]['count'] += $count;
        }
        if ($perDepartment !== []) {
            $lines[] = '- Wacht op goedkeuring: '.collect($perDepartment)->sortBy('sort')
                ->map(fn (array $d) => "{$d['name']} {$d['count']}")->implode(', ');
        }

        return $lines;
    }
}
