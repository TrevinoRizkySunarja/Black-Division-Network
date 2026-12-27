<?php

namespace App\Services\Trading;

use App\Jobs\StartTradingJob;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\TradingJob;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Work on old prices that somebody asked for: a trial of the pilot, or a test of one rule. queued -> running -> done or
 * failed, and an end is final. Like App\Services\Teams\TeamRuns every change is one conditional UPDATE.
 */
class TradingJobs
{
    /** Without a sign of life for this long, a job has failed. */
    public const SILENT_MINUTES = 30;

    private const NAMES = ['trial' => 'Proefrit', 'test' => 'Test', TradingJob::ROUND => 'Ronde'];

    public function __construct(private readonly PilotContract $pilot, private readonly LabContract $lab) {}

    public function start(string $kind, string $title, mixed $input, User $by): TradingJob
    {
        $input = $kind === 'trial' ? $this->trialInput($input) : $this->testInput($input);

        $job = DB::transaction(function () use ($kind, $title, $input, $by) {
            $job = $this->create(['kind' => $kind, 'title' => $title, 'input' => $input, 'status' => 'queued', 'created_by' => $by->id]);
            $this->event($job, 'owner', 'job_started', 'gestart', ['user_id' => $by->id]);

            return $job;
        });
        StartTradingJob::dispatch($job);

        return $job->refresh();
    }

    /** What the agents report. A repeat changes nothing. */
    public function report(TradingJob $job, string $status, ?float $progress, ?object $result, ?string $error): TradingJob
    {
        $text = null;
        if ($status === 'done' && in_array($job->status, TradingJob::LIVE, true)) {
            // As arrays to check, as objects to keep.
            $text = json_encode($result, JSON_PRESERVE_ZERO_FRACTION | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $plain = json_decode($text, true);
            $job->kind === 'trial' ? $this->pilot->check($plain, $job->input, at: 'result') : $this->lab->test($plain, $job->input);
        }

        return DB::transaction(function () use ($job, $status, $progress, $text, $error) {
            $changed = match ($status) {
                'running' => $this->claim($job, ['status' => 'running', 'heard_at' => now()] + ($progress === null ? [] : ['progress' => max($progress, $job->progress)])),
                'done' => $text !== null && $this->finish($job, $text), // the first result counts
                'failed' => $this->fail($job, $error ?: 'De agents konden dit niet afmaken.'),
            };
            $job->refresh();
            if (! $changed && $job->status !== $status) {
                throw new PilotConflict("This job already ended ({$job->status}).");
            }

            return $job;
        });
    }

    /** Ends a job that is still busy; false when it had ended already. */
    public function fail(TradingJob $job, string $error, ?callable $only = null): bool
    {
        return DB::transaction(function () use ($job, $error, $only) {
            if (! $this->claim($job, ['status' => 'failed', 'error' => $error, 'finished_at' => now()], $only)) {
                return false;
            }
            $this->event($job, 'pilot', 'job_failed', "mislukt. {$error}");

            return true;
        });
    }

    /** The last report of the pilot, kept when somebody starts a new round. */
    public function keepRound(string $report, User $by): TradingJob
    {
        return $this->create(['kind' => TradingJob::ROUND, 'title' => 'Afgesloten ronde', 'input' => json_decode($report, true)['settings'], 'status' => 'done',
            'progress' => 1, 'result' => $report, 'created_by' => $by->id, 'finished_at' => now()]);
    }

    /** Jobs that went quiet, for example because the agents service or the queue worker is down. */
    public function expire(): int
    {
        $silent = fn ($query) => $query->where('heard_at', '<', now()->subMinutes(self::SILENT_MINUTES));

        return TradingJob::whereIn('status', TradingJob::LIVE)->tap($silent)->get()
            ->filter(fn (TradingJob $job) => $this->fail($job, $job->status === 'queued'
                ? 'Niet opgepakt binnen '.self::SILENT_MINUTES.' minuten. Controleer of de wachtrij en de agents draaien.'
                : 'De agents lieten '.self::SILENT_MINUTES.' minuten niets van zich horen.', $silent))
            ->count();
    }

    private function trialInput(mixed $input): array
    {
        if (Agent::where('key', Pilot::AGENT)->value('enabled') !== true) {
            throw ValidationException::withMessages(['kind' => 'De Pilot staat uit bij de agents. Zet hem daar eerst aan.']);
        }

        return PilotSettings::check($input, 'input');
    }

    private function testInput(mixed $input): array
    {
        $market = is_array($input) && is_string($input['market'] ?? null) ? $input['market'] : '';
        $strategy = is_array($input) ? $input['strategy'] ?? null : null;
        $timeframes = array_values(array_intersect(Markets::timeframes($market), in_array($strategy, Markets::INTRADAY, true) ? Markets::INTRADAY_TIMEFRAMES : Markets::TIMEFRAMES));

        $data = Validator::make(['input' => $input], [
            'input' => ['required', 'array:strategy,market,timeframe,side,params'],
            'input.strategy' => ['required', Rule::in(Markets::STRATEGIES)],
            'input.market' => ['required', Rule::in(Markets::ALL)],
            'input.timeframe' => ['required', Rule::in($timeframes)],
            'input.side' => ['required', Rule::in(LabContract::sides($market))],
            'input.params' => ['nullable', 'array', 'max:12'],
            'input.params.*' => ['required', 'numeric', 'between:-1000000,1000000'],
        ], [
            'input.timeframe.in' => 'Deze regel en deze markt gaan niet samen met deze candles. Kies uit: '.implode(', ', $timeframes).'.',
            'input.side.in' => 'Een aandelen-token testen we alleen long.',
        ])->validate()['input'];
        foreach (array_keys($data['params'] ?? []) as $name) {
            if (! is_string($name) || preg_match('/^[a-z][a-z0-9_]{0,39}$/', $name) !== 1) {
                throw ValidationException::withMessages(['input.params' => 'Een waarde heeft een naam in kleine letters nodig.']);
            }
        }

        return array_intersect_key($data, array_flip(['strategy', 'market', 'timeframe', 'side']))
            + ['params' => ($data['params'] ?? []) === [] ? null : array_map(fn ($value) => $value + 0, $data['params'])];
    }

    private function create(array $values): TradingJob
    {
        return tap((new TradingJob)->forceFill($values + ['uuid' => (string) Str::uuid(), 'heard_at' => now()]))->save();
    }

    private function finish(TradingJob $job, string $result): bool
    {
        if (! $this->claim($job, ['status' => 'done', 'progress' => 1, 'result' => $result, 'heard_at' => now(), 'finished_at' => now()])) {
            return false;
        }
        $this->event($job, 'pilot', 'job_done', 'klaar');

        return true;
    }

    private function claim(TradingJob $job, array $changes, ?callable $only = null): bool
    {
        return TradingJob::whereKey($job->id)->whereIn('status', TradingJob::LIVE)
            ->when($only, fn ($query) => $query->tap($only))
            ->increment('updates', 1, $changes) === 1;
    }

    private function event(TradingJob $job, string $agent, string $type, string $what, array $payload = []): void
    {
        AgentEvent::record($agent, "trading.{$type}", self::NAMES[$job->kind]." \"{$job->title}\": {$what}", ['job' => $job->uuid] + $payload);
    }
}
