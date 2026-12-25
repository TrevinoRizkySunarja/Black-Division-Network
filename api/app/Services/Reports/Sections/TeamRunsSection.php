<?php

namespace App\Services\Reports\Sections;

use App\Models\Department;
use App\Models\TeamRun;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** Assignments: which drafts wait for approval, and what started, was decided or failed in the last 24 hours. */
class TeamRunsSection implements ReportSection
{
    private const NAMED = 5;

    public function title(): string
    {
        return 'Opdrachten';
    }

    public function lines(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $started = TeamRun::whereBetween('created_at', [$from, $to])->count();
        $busy = TeamRun::whereIn('status', TeamRun::LIVE)->count();
        $decided = TeamRun::whereBetween('decided_at', [$from, $to])->get(['status'])->countBy('status');
        $failed = TeamRun::where('status', 'failed')->whereBetween('finished_at', [$from, $to])->oldest('id')->get();
        $waiting = TeamRun::where('status', 'review')->oldest('id')->get();

        $counts = array_filter([
            'nieuw' => $started, 'bezig' => $busy,
            'goedgekeurd' => $decided['approved'] ?? 0, 'afgewezen' => $decided['rejected'] ?? 0,
        ]);

        return array_values(array_filter([
            $counts === [] ? null : '- Teams: '.collect($counts)->map(fn (int $n, string $what) => "{$n} {$what}")->implode(', '),
            $this->named('Concept wacht op goedkeuring', $waiting),
            $this->named('Mislukt', $failed),
        ]));
    }

    private function named(string $label, Collection $runs): ?string
    {
        if ($runs->isEmpty()) {
            return null;
        }
        $names = Department::pluck('name', 'key');
        $list = $runs->take(self::NAMED)->map(fn (TeamRun $run) => "{$run->title} (".($names[$run->department] ?? $run->department).')')->implode('; ');
        $more = $runs->count() - self::NAMED;

        return "- {$label}: {$list}".($more > 0 ? " en nog {$more}" : '');
    }
}
