<?php

namespace App\Services\Exports;

use App\Models\Action;

/** The agent's `reason` only: the owner's `decision_note` is never exported. */
class ActionsExport implements Exporter
{
    public function headers(): array
    {
        return ['Nr', 'Aangemaakt', 'Soort', 'Status', 'Reden', 'Besloten op', 'Besloten door'];
    }

    public function rows(ExportRange $range): iterable
    {
        $query = Action::with('decider:id,name')
            ->select(['id', 'type', 'status', 'reason', 'decided_by', 'decided_at', 'created_at'])
            ->where('created_at', '>=', $range->since())->where('created_at', '<', $range->until());

        foreach ($query->lazyById(500) as $a) {
            yield [
                $a->id,
                $range->dateTimeCell($a->created_at),
                CellSanitizer::text($a->type),
                CellSanitizer::text($a->status),
                CellSanitizer::text($a->reason),
                $range->dateTimeCell($a->decided_at),
                CellSanitizer::text($a->decider?->name),
            ];
        }
    }
}
