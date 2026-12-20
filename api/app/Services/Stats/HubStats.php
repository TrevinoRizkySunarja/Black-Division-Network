<?php

namespace App\Services\Stats;

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/** Numbers for the hub board (GET /api/stats). Aggregates only: no personal data. */
class HubStats
{
    private const DAYS = 14;

    private const ACTION_FIELDS = ['id', 'type', 'reason', 'created_at', 'decided_at'];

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
        $events = fn (string $type) => AgentEvent::where('type', $type)->where('created_at', '>=', $since)->count();

        return [
            'chats' => Conversation::where('created_at', '>=', $since)->count(),
            'answered' => $events('chat.answered'),
            'handed_off' => $events('chat.handed_off'),
            'contact_forms' => ContactSubmission::where('created_at', '>=', $since)->count(),
            'pending_actions' => Action::where('status', 'pending')->count(),
            'pending_older_than_24h' => Action::where('status', 'pending')->where('created_at', '<', $now->copy()->subDay())->count(),
        ];
    }

    private function rates(Carbon $since): array
    {
        $count = fn (string $type) => AgentEvent::where('type', $type)->where('created_at', '>=', $since)->count();
        $answered = $count('chat.answered');
        $handedOff = $count('chat.handed_off');

        $done = Action::where('status', 'done')->where('created_at', '>=', $since)->get(['created_at', 'decided_at']);
        $quick = $done->filter(fn (Action $a) => $a->decided_at !== null && $a->created_at->diffInSeconds($a->decided_at, false) <= 3600)->count();

        $handoffs = Action::where('type', 'chat_handoff')->where('created_at', '>=', $since);
        $handoffTotal = (clone $handoffs)->count();
        $handoffResolved = (clone $handoffs)->where('status', '!=', 'pending')->count();

        return [
            'auto_answer' => $this->ratio($answered, $answered + $handedOff),
            'approved_within_1h' => $this->ratio($quick, $done->count()),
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

        $bump = function (Collection $rows, string $field) use (&$days) {
            foreach ($rows as $createdAt) {
                $date = Carbon::parse($createdAt, 'UTC')->setTimezone($this->tz)->toDateString();
                if (isset($days[$date])) {
                    $days[$date][$field]++;
                }
            }
        };

        $bump(Conversation::where('created_at', '>=', $since)->pluck('created_at'), 'chats');
        $bump(ContactSubmission::where('created_at', '>=', $since)->pluck('created_at'), 'contact_forms');
        $bump(AgentEvent::where('type', 'chat.answered')->where('created_at', '>=', $since)->pluck('created_at'), 'answered');
        $bump(AgentEvent::where('type', 'chat.handed_off')->where('created_at', '>=', $since)->pluck('created_at'), 'handed_off');

        return array_values($days);
    }

    private function actions(Carbon $since): array
    {
        $column = fn (string $status) => Action::where('status', $status)->where('created_at', '>=', $since)
            ->orderByDesc('created_at')->orderByDesc('id')->limit(20)->get()
            ->map(fn (Action $a) => $a->only(self::ACTION_FIELDS))->all();

        return ['pending' => $column('pending'), 'done' => $column('done'), 'rejected' => $column('rejected')];
    }

    private function topUnanswered(Carbon $since): array
    {
        $prefix = 'Not answered automatically: ';

        return AgentEvent::where('type', 'chat.unanswered')->where('created_at', '>=', $since)
            ->orderByDesc('created_at')->orderByDesc('id')->get(['summary', 'payload'])
            ->groupBy(fn (AgentEvent $e) => $e->payload['question_key'] ?? $e->summary)
            ->map(fn (Collection $group) => [
                'question' => str_starts_with($group[0]->summary, $prefix) ? substr($group[0]->summary, strlen($prefix)) : $group[0]->summary,
                'count' => $group->count(),
            ])
            ->sortByDesc('count')->take(5)->values()->all();
    }
}
