<?php

namespace App\Services\Trading;

use App\Http\Controllers\Owner\TradingController;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\TradingPilot;
use App\Models\User;
use App\Services\Departments\EditConflict;
use Carbon\CarbonInterface;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The automatic practice agent, on paper only. The agents service does the sums; this keeps the settings, the state and the
 * last report, and decides whose turn it is.
 *
 * `revision` goes up when a person changes something, so a report that was made before that is refused (409). Every write
 * starts with one conditional UPDATE that holds the row, also on SQLite.
 */
class Pilot
{
    public const AGENT = 'trading.pilot';

    /** The agent as it is named in the activity feed. */
    private const SLUG = 'pilot';

    public const STATE_MAX = 2 * 1024 * 1024;

    public const REPORT_MAX = 1024 * 1024;

    /** After a long silence more reviews can come in at once; the feed gets the last few. */
    private const EVENTS_MAX = 3;

    private const NAMES = [
        'budget' => 'startbedrag', 'markets' => 'markten', 'style' => 'stijl', 'strategies' => 'regels', 'shorts' => 'short gaan', 'risk_per_trade' => 'risico per trade',
        'max_exposure' => 'grootste inzet', 'max_positions' => 'aantal posities', 'daily_loss' => 'verlies per dag', 'max_drawdown' => 'diepste daling',
        'evidence' => 'bewijs', 'adjust' => 'bijsturen', 'review_every' => 'terugkijken',
    ];

    public function __construct(private readonly PilotContract $contract, private readonly TradingJobs $jobs) {}

    /** For the portal. */
    public function show(): array
    {
        $pilot = $this->row();
        $agent = $this->agent();

        return [
            'running' => $pilot->running,
            'enabled' => (bool) $agent?->enabled,
            'settings' => $pilot->settings,
            'revision' => $pilot->revision,
            'report' => $this->json($pilot->report),
            'updated_at' => $pilot->report_at?->toJSON(),
            'started_at' => $pilot->started_at?->toJSON(),
            'instructions' => $agent?->workflow,
            'limits' => PilotSettings::limits(),
            'disclaimer' => TradingController::DISCLAIMER,
        ];
    }

    /** For the engine. Off in the register is off, whatever the switch on the page says. */
    public function work(): array
    {
        $pilot = $this->row();
        $agent = $this->agent();

        return [
            'running' => $pilot->running && $agent?->enabled === true,
            'revision' => $pilot->revision,
            'settings' => $pilot->settings,
            'state' => $this->json($pilot->state),
            'decisions' => $pilot->decisions,
            'instructions' => $agent?->workflow,
            'started_at' => $pilot->started_at?->toJSON(),
        ];
    }

    /**
     * What the engine made of it. The report is checked before anything is stored.
     *
     * @param  object  $data  the body as objects, so {} stays {} in what is kept
     */
    public function report(object $data): int
    {
        $state = $this->encode($data->state);
        $report = $this->encode($data->report);
        foreach (['state' => [$state, self::STATE_MAX], 'report' => [$report, self::REPORT_MAX]] as $field => [$text, $max]) {
            if (strlen($text) > $max) {
                throw ValidationException::withMessages([$field => "{$field} is larger than ".($max / 1024 / 1024).' MB.']);
            }
        }
        $checked = json_decode($report, true);

        return DB::transaction(function () use ($data, $state, $report, $checked) {
            $late = new PilotConflict('Somebody changed the pilot, or switched it off. Read it again.');
            $claimed = $this->agent()?->enabled === true
                && TradingPilot::whereKey(1)->where('revision', $data->revision)->where('running', true)->increment('updates') === 1;
            if (! $claimed) {
                throw $late;
            }
            $pilot = $this->row();
            $this->contract->check($checked, $pilot->settings, max($pilot->settings_at, $pilot->started_at));

            $before = json_decode((string) $pilot->report, true);
            // On the drawdown limit everything closes at the next open; only then there is nothing left to do.
            $halted = $checked['status'] === 'stopped' && $checked['positions'] === [];
            $pilot->forceFill(['state' => $state, 'report' => $report, 'report_at' => now(), 'decisions' => [], 'running' => ! $halted])->save();
            Agent::where('key', self::AGENT)->update(['last_run_at' => now()]);
            $this->tell($before, $checked);

            return $pilot->revision;
        }, 3);
    }

    /** New settings keep the money and the history. */
    public function configure(array $settings, ?int $seen, User $by): void
    {
        $this->change($seen, function (TradingPilot $pilot) use ($settings, $by) {
            $changed = array_filter(array_keys($settings), fn (string $field) => ! PilotSettings::same([$settings[$field]], [$pilot->settings[$field] ?? null]));
            if ($changed === []) {
                return false;
            }
            $pilot->forceFill(['settings' => $settings, 'settings_at' => now()]);
            $this->event('pilot_settings', 'instellingen veranderd ('.implode(', ', array_map(fn (string $field) => self::NAMES[$field], $changed)).')', $by, ['changed' => array_values($changed)]);

            return true;
        });
    }

    public function start(User $by): void
    {
        if ($this->agent()?->enabled !== true) {
            throw ValidationException::withMessages(['pilot' => 'De Pilot staat uit bij de agents. Zet hem daar eerst aan.']);
        }
        $this->switch(true, $by);
    }

    /** What is open stays open on paper, and nobody looks at it until the next start. */
    public function stop(User $by): void
    {
        $this->switch(false, $by);
    }

    /** A new round with the same settings. The old report is kept first, as a finished job. */
    public function reset(User $by): void
    {
        $this->change(null, function (TradingPilot $pilot) use ($by) {
            if ($pilot->state === null && $pilot->report === null) {
                return false;
            }
            $kept = $pilot->report === null ? null : $this->jobs->keepRound($pilot->report, $by);
            $pilot->forceFill(['state' => null, 'report' => null, 'report_at' => null, 'decisions' => []]);
            $this->event('pilot_reset', 'opnieuw begonnen'.($kept === null ? '' : ', de oude ronde is bewaard'), $by, $kept === null ? [] : ['job' => $kept->uuid]);

            return true;
        });
    }

    /** Yes or no to a change the pilot proposed. The engine reads the answer at its next look. */
    public function decide(string $id, bool $accept, User $by): void
    {
        $this->change(null, function (TradingPilot $pilot) use ($id, $accept, $by) {
            $report = $this->json($pilot->report);
            $change = collect($report->reviews ?? [])->flatMap(fn (object $review) => $review->changes)->firstWhere('id', $id);
            if ($change?->status !== 'proposed') {
                throw new PilotConflict('Dit voorstel wacht niet (meer) op een antwoord.');
            }
            $change->status = $accept ? 'accepted' : 'rejected';
            $pilot->forceFill(['report' => $this->encode($report), 'decisions' => [...$pilot->decisions, ['change_id' => $id, 'accept' => $accept]]]);
            $this->event('pilot_change', 'voorstel '.($accept ? 'goedgekeurd' : 'afgewezen').": {$change->reason}", $by, ['change' => $id, 'status' => $change->status]);

            return true;
        });
    }

    /** One line for the morning report, or null for a pilot that is off and did nothing since $from. */
    public function line(CarbonInterface $from): ?string
    {
        $pilot = $this->row();
        $report = json_decode((string) $pilot->report, true);
        if (! $pilot->running && ($report === null || $pilot->report_at->lessThan($from))) {
            return null;
        }
        if ($report === null) {
            return 'Pilot: staat aan, nog geen resultaat';
        }
        $pct = fn (float|int $value) => ($value > 0 ? '+' : '').number_format($value * 100, 1, ',', '.').'%';

        return sprintf('Pilot (%s): %s, %s sinds het begin, vasthouden %s, %d trades', match (true) {
            $report['status'] === 'stopped' && ! $pilot->running => 'gestopt op de verliesgrens',
            $pilot->running => 'aan',
            default => 'uit',
        }, Dec::euro(Dec::of($report['equity'], Dec::CASH)), $pct($report['net_return']), $pct($report['benchmark_return']), $report['trades_count']);
    }

    private function switch(bool $on, User $by): void
    {
        $this->change(null, function (TradingPilot $pilot) use ($on, $by) {
            if ($pilot->running === $on && ! ($on && $this->waitsForStart($pilot))) {
                return false;
            }
            $pilot->forceFill(['running' => $on] + ($on ? ['started_at' => now()] : []));
            $this->event($on ? 'pilot_started' : 'pilot_stopped', $on ? 'aangezet (papier)' : 'uitgezet', $by);

            return true;
        });
    }

    /** It reached the drawdown limit and is still closing: a start in between counts too. */
    private function waitsForStart(TradingPilot $pilot): bool
    {
        return $this->json($pilot->report)?->status === 'stopped' && ($pilot->started_at === null || $pilot->started_at->lessThanOrEqualTo($pilot->report_at));
    }

    /**
     * Everything a person changes goes through here: one at a time, and a new revision.
     *
     * @param  ?int  $seen  the revision on their screen; null skips the check
     * @param  Closure(TradingPilot): bool  $apply  fills the row; false when there was nothing to change
     */
    private function change(?int $seen, Closure $apply): void
    {
        DB::transaction(function () use ($seen, $apply) {
            // First a write, so two people at once wait for each other on SQLite too.
            TradingPilot::insertOrIgnore(['id' => 1, 'settings' => json_encode(PilotSettings::DEFAULTS), 'decisions' => '[]', 'created_at' => now(), 'updated_at' => now()]);
            TradingPilot::whereKey(1)->increment('updates');
            $pilot = $this->row();
            if ($seen !== null && $seen !== $pilot->revision) {
                throw new EditConflict;
            }
            if ($apply($pilot)) {
                $pilot->revision++;
                $pilot->save();
            }
        }, 3);
    }

    /** The row, or what it would be before anybody touched it. */
    private function row(): TradingPilot
    {
        return TradingPilot::find(1)
            ?? (new TradingPilot)->forceFill(['running' => false, 'revision' => 1, 'settings' => PilotSettings::DEFAULTS, 'decisions' => []]);
    }

    private function agent(): ?Agent
    {
        return Agent::where('key', self::AGENT)->first();
    }

    /** What is new in this report compared to the last one, for the activity feed. */
    private function tell(?array $before, array $now): void
    {
        $known = array_flip(array_column($before['reviews'] ?? [], 'id'));
        $new = array_filter($now['reviews'], fn (array $review) => ! isset($known[$review['id']]));
        usort($new, fn (array $a, array $b) => $a['ts'] <=> $b['ts']);
        foreach (array_slice($new, -self::EVENTS_MAX) as $review) {
            $this->event('pilot_review', "teruggekeken. {$review['summary']}", null, ['review' => $review['id'], 'by' => $review['by']]);
            foreach ($review['changes'] as $change) {
                $this->event('pilot_change', ($change['status'] === 'proposed' ? 'voorstel, wacht op een antwoord: ' : 'bijgestuurd: ').$change['reason'], null,
                    ['change' => $change['id'], 'kind' => $change['kind'], 'status' => $change['status']]);
            }
        }
        if ($now['status'] === 'stopped' && ($before['status'] ?? null) !== 'stopped') {
            $this->event('pilot_stopped', "gestopt tot iemand hem weer aanzet. {$now['now']}", null);
        }
    }

    private function event(string $type, string $what, ?User $by, array $payload = []): void
    {
        AgentEvent::record($by === null ? self::SLUG : 'owner', "trading.{$type}", "Pilot: {$what}", ($by === null ? [] : ['user_id' => $by->id]) + $payload);
    }

    private function encode(mixed $value): string
    {
        return json_encode($value, JSON_PRESERVE_ZERO_FRACTION | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    private function json(?string $text): ?object
    {
        return $text === null ? null : json_decode($text);
    }
}
