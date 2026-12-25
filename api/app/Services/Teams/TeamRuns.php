<?php

namespace App\Services\Teams;

use App\Jobs\StartTeamRun;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\TeamRun;
use App\Models\TeamStep;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The life of an assignment: queued -> running -> review -> approved or rejected, or failed on the way.
 *
 * Every change starts with one conditional UPDATE on the run (claim). It only matches while the run still has the
 * status the change needs, and it holds the row until the transaction ends. So a late or repeated call can never
 * move a run backwards, and a double tap approves once.
 *
 * Nothing here sends or publishes: an approved run is an approved draft.
 */
class TeamRuns
{
    /** Without a sign of life for this long, a run has failed. */
    public const SILENT_MINUTES = 15;

    /** The five, then the one revision: the Maker again and a last look by the Reflector. */
    public const ORDER = [1 => 'tracker', 2 => 'predictor', 3 => 'commander', 4 => 'maker', 5 => 'reflector', 6 => 'maker', 7 => 'reflector'];

    /** @param  array{department: string, title: string, brief: string}  $data */
    public function start(array $data, User $by): TeamRun
    {
        $team = $this->team($data['department']);

        $run = DB::transaction(function () use ($data, $by, $team) {
            $run = TeamRun::create($data + ['uuid' => (string) Str::uuid(), 'status' => 'queued', 'created_by' => $by->id, 'heard_at' => now()]);
            foreach (Agent::TEAM_ROLES as $i => $role) {
                $run->steps()->create(['position' => $i + 1, 'role' => $role, 'agent' => $team[$role]->slug(), 'status' => 'waiting']);
            }
            $this->event($run, 'owner', 'team.started', 'nieuwe opdracht', ['user_id' => $by->id]);

            return $run;
        });
        StartTeamRun::dispatch($run);

        return $run->refresh();
    }

    /**
     * The five agents of a department by role.
     *
     * @return Collection<string, Agent>
     *
     * @throws ValidationException when this department cannot take an assignment now
     */
    public function team(string $key): Collection
    {
        $department = Department::where('key', $key)->first();
        $problem = match (true) {
            $department === null => 'Deze afdeling bestaat niet.',
            $key === 'trading' => 'Trading neemt geen opdrachten aan: dat team werkt in de papieren desk en het lab.',
            default => null,
        };

        $team = $department?->agents()->whereIn('role', Agent::TEAM_ROLES)->get()->keyBy('role') ?? collect();
        if ($problem === null && $team->count() < count(Agent::TEAM_ROLES)) {
            $problem = 'Dit team is niet compleet.';
        }
        $off = $team->where('enabled', false)->pluck('name');
        if ($problem === null && $off->isNotEmpty()) {
            $problem = 'Staat uit: '.$off->implode(', ').'. Zet het hele team aan en probeer het opnieuw.';
        }
        if ($problem !== null) {
            throw ValidationException::withMessages(['department' => $problem]);
        }

        return $team;
    }

    /** @param  array{role: string, agent: string, status: string, output?: ?string, verdict?: ?string}  $data */
    public function step(TeamRun $run, int $position, array $data): TeamRun
    {
        return DB::transaction(function () use ($run, $position, $data) {
            $live = $this->claim($run, TeamRun::LIVE, ['status' => 'running', 'heard_at' => now()]);
            $step = $run->steps()->where('position', $position)->first();
            if (! $live) {
                return $step?->status === $data['status'] ? $run->refresh() : throw $this->ended($run);
            }

            $step ??= $this->revision($run, $position);
            if ($step->role !== $data['role'] || $step->agent !== $data['agent']) {
                throw ValidationException::withMessages(['agent' => "Step {$position} belongs to {$step->agent} ({$step->role})."]);
            }
            if ($step->status === $data['status']) {
                return $run->refresh(); // a repeated call: the first one counts
            }
            if (in_array($step->status, ['done', 'failed'], true)) {
                throw new TeamRunConflict("Step {$position} is already {$step->status}.");
            }
            if ($position > 1 && $run->steps()->where('position', $position - 1)->value('status') !== 'done') {
                throw new TeamRunConflict("Step {$position} cannot start before the step before it is done.");
            }

            $ended = $data['status'] !== 'running';
            $step->fill([
                'status' => $data['status'],
                'output' => $data['output'] ?? null,
                'verdict' => $data['status'] === 'done' ? $data['verdict'] ?? null : null,
                'started_at' => $step->started_at ?? now(),
                'finished_at' => $ended ? now() : null,
            ])->save();

            $run->refresh();
            if ($step->status === 'done') {
                Agent::where('key', "{$run->department}.{$step->agent}")->update(['last_run_at' => now()]);
                $this->event($run, $step->agent, 'team.step', $step->verdict === 'revise'
                    ? 'Reflector heeft nog punten'
                    : ucfirst($step->role).' is klaar', ['position' => $position]);
            }

            return $run;
        });
    }

    /** What the agents service reports about the whole run. */
    public function report(TeamRun $run, string $status, ?string $result = null, ?string $error = null): TeamRun
    {
        return DB::transaction(function () use ($run, $status, $result, $error) {
            $changed = match ($status) {
                'running' => $this->claim($run, TeamRun::LIVE, ['status' => 'running', 'heard_at' => now()]),
                'review' => $this->finish($run, $result),
                'failed' => $this->fail($run, $error ?: 'Het team kon de opdracht niet afmaken.'),
            };
            $run->refresh();

            return $changed || $run->status === $status ? $run : throw $this->ended($run);
        });
    }

    /** The draft is good. Nothing is sent: what happens with it is up to the owner. */
    public function approve(TeamRun $run, User $by): TeamRun
    {
        return $this->decide($run, $by, 'approved', null);
    }

    public function reject(TeamRun $run, User $by, string $reason): TeamRun
    {
        return $this->decide($run, $by, 'rejected', $reason);
    }

    /** Ends a run that is still busy; false when it had ended already. */
    public function fail(TeamRun $run, string $error, ?callable $only = null): bool
    {
        return DB::transaction(function () use ($run, $error, $only) {
            if (! $this->claim($run, TeamRun::LIVE, ['status' => 'failed', 'error' => $error, 'finished_at' => now()], $only)) {
                return false;
            }
            $run->steps()->where('status', 'running')->update(['status' => 'failed', 'finished_at' => now()]);
            $this->event($run, $run->steps()->where('role', 'commander')->value('agent') ?? 'commander', 'team.failed', 'mislukt. '.$error);

            return true;
        });
    }

    /** Runs that went quiet, for example because the agents service or the queue worker is down. */
    public function expire(): int
    {
        $silent = fn ($query) => $query->where('heard_at', '<', now()->subMinutes(self::SILENT_MINUTES));

        return TeamRun::whereIn('status', TeamRun::LIVE)->tap($silent)->get()
            ->filter(fn (TeamRun $run) => $this->fail($run, $run->status === 'queued'
                ? 'De opdracht is niet opgepakt binnen '.self::SILENT_MINUTES.' minuten. Controleer of de wachtrij en de agents draaien.'
                : 'Het team liet '.self::SILENT_MINUTES.' minuten niets van zich horen.', $silent))
            ->count();
    }

    private function finish(TeamRun $run, ?string $result): bool
    {
        if (! $this->claim($run, TeamRun::LIVE, ['status' => 'review', 'result' => $result, 'heard_at' => now(), 'finished_at' => now()])) {
            return false;
        }

        $steps = $run->steps()->get();
        $last = $steps->last();
        // Complete: everybody is done, and a result that was sent back has had its revision.
        if ($steps->contains(fn (TeamStep $s) => $s->status !== 'done') || ($last->position === 5 && $last->verdict === 'revise')) {
            throw new TeamRunConflict('The team has not finished its steps yet.');
        }
        $this->event($run, $last->agent, 'team.review', 'concept wacht op goedkeuring');

        return true;
    }

    private function decide(TeamRun $run, User $by, string $status, ?string $note): TeamRun
    {
        return DB::transaction(function () use ($run, $by, $status, $note) {
            if (! $this->claim($run, ['review'], ['status' => $status, 'decided_by' => $by->id, 'decided_at' => now(), 'decision_note' => $note])) {
                throw new TeamRunConflict('Deze opdracht wacht niet (meer) op goedkeuring.');
            }
            $this->event($run, 'owner', "team.{$status}", $status === 'approved' ? 'concept goedgekeurd' : 'concept afgewezen', ['user_id' => $by->id]);

            return $run->refresh();
        });
    }

    /** Steps 6 and 7 exist only after the Reflector sent the result back, and there is no second round. */
    private function revision(TeamRun $run, int $position): TeamStep
    {
        $first = $run->steps()->get()->keyBy('position');
        if ($first[5]->verdict !== 'revise') {
            throw new TeamRunConflict('The Reflector did not ask for a revision.');
        }
        $role = self::ORDER[$position];

        return $run->steps()->make(['position' => $position, 'role' => $role, 'agent' => $first->firstWhere('role', $role)->agent, 'status' => 'waiting']);
    }

    private function claim(TeamRun $run, array $from, array $changes, ?callable $only = null): bool
    {
        return TeamRun::whereKey($run->id)->whereIn('status', $from)
            ->when($only, fn ($query) => $query->tap($only))
            ->increment('updates', 1, $changes) === 1;
    }

    private function ended(TeamRun $run): TeamRunConflict
    {
        return new TeamRunConflict("This run already ended ({$run->refresh()->status}).");
    }

    private function event(TeamRun $run, string $agent, string $type, string $what, array $payload = []): void
    {
        $name = Department::where('key', $run->department)->value('name') ?? $run->department;
        AgentEvent::record($agent, $type, "{$name}, \"{$run->title}\": {$what}", ['run' => $run->uuid, 'department' => $run->department] + $payload);
    }
}
