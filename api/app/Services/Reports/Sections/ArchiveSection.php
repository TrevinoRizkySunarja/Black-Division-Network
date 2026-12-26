<?php

namespace App\Services\Reports\Sections;

use App\Models\AgentEvent;
use Carbon\CarbonImmutable;

/** What the Archivist (blackdivision:prune) removed in the last 24 hours, from its archive.pruned events. */
class ArchiveSection implements ReportSection
{
    /** payload key => [one, many] */
    private const COUNTS = [
        'conversations' => ['gesprek', 'gesprekken'],
        'contact_submissions' => ['formulier', 'formulieren'],
        'events' => ['event', 'events'],
        'actions' => ['actie', 'acties'],
        'team_runs' => ['opdracht', 'opdrachten'],
        'board_items' => ['item van een bord', 'items van borden'],
        'equity_points' => ['equity-punt', 'equity-punten'],
    ];

    public function title(): string
    {
        return 'Archief';
    }

    public function about(): ?string
    {
        return null;
    }

    public function lines(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $totals = array_fill_keys(array_keys(self::COUNTS), 0);
        AgentEvent::where('type', 'archive.pruned')->whereBetween('created_at', [$from, $to])->get()
            ->each(function (AgentEvent $event) use (&$totals) {
                foreach ($totals as $key => $sum) {
                    $totals[$key] = $sum + (int) ($event->payload[$key] ?? 0);
                }
            });

        if (array_sum($totals) === 0) {
            return [];
        }

        $parts = array_map(fn (string $key) => $totals[$key].' '.self::COUNTS[$key][$totals[$key] === 1 ? 0 : 1], array_keys($totals));

        return ['- Opgeschoond (bewaartermijn): '.implode(', ', $parts)];
    }
}
