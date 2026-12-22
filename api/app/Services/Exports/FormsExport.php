<?php

namespace App\Services\Exports;

use App\Models\ContactSubmission;

class FormsExport implements Exporter
{
    public function headers(): array
    {
        return ['Nr', 'Ontvangen', 'Soort', 'Status', 'Naam', 'E-mail', 'Bericht', 'Toegewezen aan'];
    }

    public function rows(ExportRange $range): iterable
    {
        $query = ContactSubmission::with('assignee:id,name')
            ->where('created_at', '>=', $range->since())->where('created_at', '<', $range->until());

        foreach ($query->lazyById(500) as $s) {
            yield [
                $s->id,
                $range->dateTimeCell($s->created_at),
                $s->form === 'handoff' ? 'Chat' : 'Contact',
                CellSanitizer::text($s->status),
                CellSanitizer::text($s->name),
                CellSanitizer::text($s->email),
                CellSanitizer::text($s->message),
                CellSanitizer::text($s->assignee?->name),
            ];
        }
    }
}
