<?php

namespace App\Services\Stats;

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Numbers for the hub board (GET /api/stats). Aggregates only, no personal data.
 *
 * Polled every 30 s per open portal tab, so every figure is computed in the database with a bounded
 * result: counts, at most 14 x 24 hourly buckets per series, at most 5 grouped questions.
 */
class HubStats
{
    private const DAYS = 14;

    private const ACTION_FIELDS = ['id', 'type', 'reason', 'created_at', 'decided_at'];

    private const PREFIX = 'Not answered automatically: ';

    private string $tz;

    public function __construct()
    {
        $this->tz = (string) config('blackdivision.timezone', 'Europe/Amsterdam');
    }

    public function build(): array
    {
        $now = Carbon::now();
        $startOfToday = $now->copy()->setTimezone($this->tz)->startOfDay();
        $sevenDaysAgo = $startOfToday->copy()->subDays(6)->utc();
        $fourteenDaysAgo = $startOfToday->copy()->subDays(self::DAYS - 1)->utc();

        return [
            'generated_at' => $now->copy()->utc()->toIso8601String(),
            'today' => $this->today($startOfToday->copy()->utc(), $now),
            'rates' => $this->rates($sevenDaysAgo),
            'daily' => $this->daily($startOfToday, $fourteenDaysAgo),
            'actions' => $this->actions($sevenDaysAgo),
            'top_unanswered' => $this->topUnanswered($sevenDaysAgo),
        ];
    }

    private function today(Carbon $since, Carbon $now): array
    {
        return [
            'chats' => Conversation::where('created_at', '>=', $since)->count(),
            'answered' => $this->events('chat.answered', $since)->count(),
            'handed_off' => $this->events('chat.handed_off', $since)->count(),
            'contact_forms' => ContactSubmission::where('form', 'contact')->where('created_at', '>=', $since)->count(),
            'pending_actions' => Action::where('status', 'pending')->count(),
            'pending_older_than_24h' => Action::where('status', 'pending')->where('created_at', '<', $now->copy()->subDay())->count(),
        ];
    }

    private function rates(Carbon $since): array
    {
        $answered = $this->events('chat.answered', $since)->count();
        $handedOff = $this->events('chat.handed_off', $since)->count();

        $done = Action::where('status', 'done')->where('created_at', '>=', $since);
        $doneTotal = (clone $done)->count();
        $quick = (clone $done)->whereNotNull('decided_at')->whereRaw($this->secondsBetween('created_at', 'decided_at').' <= 3600')->count();

        $handoffs = Action::where('type', 'chat_handoff')->where('created_at', '>=', $since);
        $handoffTotal = (clone $handoffs)->count();
        $handoffResolved = (clone $handoffs)->where('status', '!=', 'pending')->count();

        return [
            'auto_answer' => $this->ratio($answered, $answered + $handedOff),
            'approved_within_1h' => $this->ratio($quick, $doneTotal),
            'handoffs_resolved' => $this->ratio($handoffResolved, $handoffTotal),
        ];
    }

    private function ratio(int $part, int $whole): ?float
    {
        return $whole === 0 ? null : round($part / $whole, 2);
    }

    private function daily(Carbon $startOfToday, Carbon $since): array
    {
        $days = [];
        for ($i = self::DAYS - 1; $i >= 0; $i--) {
            $date = $startOfToday->copy()->subDays($i)->toDateString();
            $days[$date] = ['date' => $date, 'chats' => 0, 'answered' => 0, 'handed_off' => 0, 'contact_forms' => 0];
        }

        $series = [
            'chats' => Conversation::query(),
            'contact_forms' => ContactSubmission::where('form', 'contact'),
            'answered' => AgentEvent::where('type', 'chat.answered'),
            'handed_off' => AgentEvent::where('type', 'chat.handed_off'),
        ];

        // Count per UTC hour in SQL, then map hours to Amsterdam days (its offset is a whole hour).
        foreach ($series as $field => $query) {
            $hour = $this->utcHour('created_at');
            $rows = $query->where('created_at', '>=', $since)
                ->selectRaw("{$hour} as hour, count(*) as total")
                ->groupByRaw($hour)
                ->toBase()->get();

            foreach ($rows as $row) {
                $date = Carbon::parse($row->hour.':00:00', 'UTC')->setTimezone($this->tz)->toDateString();
                if (isset($days[$date])) {
                    $days[$date][$field] += (int) $row->total;
                }
            }
        }

        return array_values($days);
    }

    private function actions(Carbon $since): array
    {
        $column = fn (string $status) => Action::where('status', $status)->where('created_at', '>=', $since)
            ->orderByDesc('created_at')->orderByDesc('id')->limit(20)->get(self::ACTION_FIELDS)
            ->map(fn (Action $a) => $a->only(self::ACTION_FIELDS))->all();

        return ['pending' => $column('pending'), 'done' => $column('done'), 'rejected' => $column('rejected')];
    }

    private function topUnanswered(Carbon $since): array
    {
        $key = $this->jsonField('payload', 'question_key');
        $groups = $this->events('chat.unanswered', $since)
            ->whereRaw("{$key} is not null")
            ->selectRaw("{$key} as question_key, count(*) as total, max(id) as last_id")
            ->groupByRaw($key)
            ->orderByDesc('total')->orderByDesc('last_id')
            ->limit(5)->toBase()->get();

        $summaries = AgentEvent::whereIn('id', $groups->pluck('last_id'))->pluck('summary', 'id');

        return $groups->map(fn ($g) => [
            'question' => $this->mask($this->stripPrefix((string) $summaries[$g->last_id])),
            'count' => (int) $g->total,
        ])->values()->all();
    }

    private function events(string $type, Carbon $since): Builder
    {
        return AgentEvent::where('type', $type)->where('created_at', '>=', $since);
    }

    private function stripPrefix(string $summary): string
    {
        return str_starts_with($summary, self::PREFIX) ? substr($summary, strlen(self::PREFIX)) : $summary;
    }

    /** Visitors sometimes type their email or phone into a question: never show those on the board. */
    private function mask(string $text): string
    {
        $text = preg_replace('/[^\s@]+@[^\s@]+\.[^\s@]+/u', '[e-mail]', $text);

        return preg_replace('/\+?\d[\d\s\-()]{7,}\d/u', '[telefoon]', $text);
    }

    private function utcHour(string $column): string
    {
        return DB::getDriverName() === 'sqlite'
            ? "strftime('%Y-%m-%d %H', {$column})"
            : "DATE_FORMAT({$column}, '%Y-%m-%d %H')";
    }

    private function secondsBetween(string $from, string $to): string
    {
        return DB::getDriverName() === 'sqlite'
            ? "round((julianday({$to}) - julianday({$from})) * 86400)"
            : "TIMESTAMPDIFF(SECOND, {$from}, {$to})";
    }

    private function jsonField(string $column, string $field): string
    {
        return DB::getDriverName() === 'sqlite'
            ? "json_extract({$column}, '$.{$field}')"
            : "JSON_UNQUOTE(JSON_EXTRACT({$column}, '$.{$field}'))";
    }
}
