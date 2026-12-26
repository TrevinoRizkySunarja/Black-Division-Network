<?php

namespace App\Services\Reports\Sections;

use App\Models\Department;
use App\Models\TeamRun;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** Assignments: how many drafts wait for approval, and what started, was decided or failed in the last 24 hours.
 *  No titles: they can name a person, and a report stays when the assignment is deleted after 90 days. */
class TeamRunsSection implements ReportSection
{
    public function title(): string
    {
        return 'Opdrachten';
    }

    public function about(): ?string
    {
        return self::EVERY_DEPARTMENT;
    }

    public function lines(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $started = TeamRun::whereBetween('created_at', [$from, $to])->count();
        $busy = TeamRun::whereIn('status', TeamRun::LIVE)->count();
        $decided = TeamRun::whereBetween('decided_at', [$from, $to])->get(['status'])->countBy('status');
        $failed = TeamRun::where('status', 'failed')->whereBetween('finished_at', [$from, $to])->oldest('id')->pluck('department');
        $waiting = TeamRun::where('status', 'review')->oldest('id')->pluck('department');

        $counts = array_filter([
            'nieuw' => $started, 'bezig' => $busy,
            'goedgekeurd' => $decided['approved'] ?? 0, 'afgewezen' => $decided['rejected'] ?? 0,
        ]);

        return array_values(array_filter([
            $counts === [] ? null : '- Teams: '.collect($counts)->map(fn (int $n, string $what) => "{$n} {$what}")->implode(', '),
            $this->counted('Concept wacht op goedkeuring', $waiting),
            $this->counted('Mislukt', $failed),
        ]));
    }

    /** @param Collection<int, string> $departments the department of each assignment */
    private function counted(string $label, Collection $departments): ?string
    {
        if ($departments->isEmpty()) {
            return null;
        }
        $names = Department::pluck('name', 'key');

        return "- {$label}: {$departments->count()} (".$departments->unique()->map(fn (string $key) => $names[$key] ?? $key)->implode(', ').')';
    }
}
