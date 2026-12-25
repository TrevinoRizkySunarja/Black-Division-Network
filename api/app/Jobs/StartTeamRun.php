<?php

namespace App\Jobs;

use App\Models\Agent;
use App\Models\TeamRun;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;
use App\Services\Teams\TeamRuns;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Hands an assignment to the agents service, which answers at once and works in the background. One attempt: an
 * assignment that may have arrived is never sent twice, and the owner sees right away that it did not work.
 */
class StartTeamRun implements ShouldQueue
{
    use Queueable;

    private const UNREACHABLE = 'De agents waren niet bereikbaar of hadden het te druk. Probeer het later opnieuw.';

    public int $tries = 1;

    public bool $deleteWhenMissingModels = true;

    public function __construct(public TeamRun $run)
    {
        $this->afterCommit();
    }

    public function handle(AgentClient $agents, TeamRuns $runs): void
    {
        if ($this->run->status !== 'queued') {
            return; // timed out while it waited in the queue
        }

        try {
            // The workflows as they are now; somebody can have switched an agent off in the meantime.
            $workflows = $runs->team($this->run->department)->map(fn (Agent $agent) => $agent->workflow)->all();
            $agents->teamRun($this->run, $workflows);
        } catch (ValidationException $e) {
            $runs->fail($this->run, $e->getMessage());
        } catch (AgentUnavailable $e) {
            Log::warning('agents unavailable for a team run', ['run' => $this->run->uuid, 'error' => $e->getMessage()]);
            $this->notStarted($runs);
        }
    }

    public function failed(?Throwable $e): void
    {
        $this->notStarted(app(TeamRuns::class));
    }

    /** Only while it is still queued: when the first report is already in, the team did get the assignment. */
    private function notStarted(TeamRuns $runs): void
    {
        $runs->fail($this->run, self::UNREACHABLE, fn ($query) => $query->where('status', 'queued'));
    }
}
