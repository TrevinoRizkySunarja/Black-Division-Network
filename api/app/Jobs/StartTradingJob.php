<?php

namespace App\Jobs;

use App\Models\TradingJob;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;
use App\Services\Trading\TradingJobs;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Hands a trial or a test to the agents service. One attempt, like StartTeamRun: what may have arrived is never sent twice. */
class StartTradingJob implements ShouldQueue
{
    use Queueable;

    private const UNREACHABLE = 'De agents waren niet bereikbaar. Probeer het later opnieuw.';

    private const REFUSED = 'De agents namen deze instellingen niet aan. Kijk de getallen van de regel na en probeer het opnieuw.';

    private const BUSY = 'Er lopen al twee proeven. Wacht tot er een klaar is en probeer het opnieuw.';

    public int $tries = 1;

    public bool $deleteWhenMissingModels = true;

    /** Not "job": the queue has a property with that name. */
    public function __construct(public TradingJob $work)
    {
        $this->afterCommit();
    }

    public function handle(AgentClient $agents, TradingJobs $jobs): void
    {
        if ($this->work->status !== 'queued') {
            return; // timed out while it waited in the queue
        }
        try {
            $agents->tradingJob($this->work);
        } catch (AgentUnavailable $e) {
            Log::warning('agents unavailable for a trading job', ['job' => $this->work->uuid, 'error' => $e->getMessage()]);
            $cause = $e->getPrevious();
            $this->notStarted($jobs, match ($cause instanceof RequestException ? $cause->response->status() : 0) {
                429 => self::BUSY,
                422 => self::REFUSED,
                default => self::UNREACHABLE,
            });
        }
    }

    public function failed(?Throwable $e): void
    {
        $this->notStarted(app(TradingJobs::class), self::UNREACHABLE);
    }

    /** Only while it is still queued: when the first report is already in, the agents did get it. */
    private function notStarted(TradingJobs $jobs, string $reason): void
    {
        $jobs->fail($this->work, $reason, fn ($query) => $query->where('status', 'queued'));
    }
}
