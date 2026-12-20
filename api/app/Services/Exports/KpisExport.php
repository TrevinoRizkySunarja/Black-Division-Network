<?php

namespace App\Services\Exports;

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Services\Stats\DayBuckets;
use Illuminate\Support\Carbon;

/** One row per day, bucketed like the hub board (hourly counts in SQL, mapped to Amsterdam days). */
class KpisExport implements Exporter
{
    public function headers(): array
    {
        return ['Datum', 'Gesprekken', 'Beantwoord', 'Overgedragen', 'Contactformulieren', 'Goedgekeurd', 'Afgewezen'];
    }

    public function rows(ExportRange $range): iterable
    {
        $fields = ['chats', 'answered', 'handed_off', 'contact_forms', 'approved', 'rejected'];
        $days = DayBuckets::emptyDays($range->firstDay(), $range->days(), $fields);
        [$since, $until] = [$range->since(), $range->until()];

        $series = [
            ['chats', Conversation::query(), 'created_at'],
            ['answered', AgentEvent::where('type', 'chat.answered'), 'created_at'],
            ['handed_off', AgentEvent::where('type', 'chat.handed_off'), 'created_at'],
            ['contact_forms', ContactSubmission::where('form', 'contact'), 'created_at'],
            ['approved', Action::where('status', 'done'), 'decided_at'],
            ['rejected', Action::where('status', 'rejected'), 'decided_at'],
        ];
        foreach ($series as [$field, $query, $column]) {
            DayBuckets::fill($days, $query, $field, $range->tz, $since, $until, $column);
        }

        foreach ($days as $day) {
            yield [
                Carbon::parse($day['date'])->format('d-m-Y'),
                $day['chats'], $day['answered'], $day['handed_off'], $day['contact_forms'], $day['approved'], $day['rejected'],
            ];
        }
    }
}
