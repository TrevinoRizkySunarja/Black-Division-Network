<?php

namespace App\Console\Commands;

use App\Models\Action;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\PaperEquityPoint;
use App\Models\TeamRun;
use App\Services\Departments\Board;
use Illuminate\Console\Command;

/** AVG retention: delete personal data older than the retention period, except what an open action still needs. */
class Prune extends Command
{
    private const EQUITY_DAYS = 90;

    protected $signature = 'blackdivision:prune';

    protected $description = 'Delete chats, contact submissions, assignments and events older than the retention period, and board items deleted 30 days ago';

    public function handle(Board $board): int
    {
        $cutoff = now()->subDays(config('blackdivision.retention_days'));
        $pending = Action::where('status', 'pending')->get(['payload'])->pluck('payload');
        $keepConversations = $pending->pluck('conversation_id')->filter()->all();
        $keepSubmissions = $pending->pluck('contact_submission_id')->filter()->all();

        $conversations = Conversation::where('updated_at', '<', $cutoff)->whereNotIn('id', $keepConversations)->delete();
        $submissions = ContactSubmission::where('created_at', '<', $cutoff)->whereNotIn('id', $keepSubmissions)->delete();
        $events = AgentEvent::where('created_at', '<', $cutoff)->delete();
        // Decided actions hold emails, questions and replies too; open ones stay until decided.
        $actions = Action::where('status', '!=', 'pending')->where('created_at', '<', $cutoff)->delete();
        // A brief can name people, and the steps repeat it (they go along by foreign key). What still waits stays,
        // and the days count from the end, so a draft that waited long is not gone the night after its approval.
        $teamRuns = TeamRun::whereIn('status', ['approved', 'rejected', 'failed'])
            ->whereRaw('COALESCE(decided_at, finished_at, created_at) < ?', [$cutoff])->delete();
        // Deleted board items could come back for 30 days; now they go for good, with their file.
        $boardItems = $board->prune();
        // The paper equity curve keeps 90 days (not personal data, so not tied to the retention setting).
        $equityPoints = PaperEquityPoint::where('at', '<', now()->subDays(self::EQUITY_DAYS))->delete();

        // The morning report's Archief section reads these counts.
        AgentEvent::record('archivist', 'archive.pruned',
            "Bewaartermijn: {$conversations} gesprekken, {$submissions} formulieren, {$events} events, {$actions} acties, {$teamRuns} opdrachten, {$boardItems} items van borden en {$equityPoints} equity-punten verwijderd.",
            ['conversations' => $conversations, 'contact_submissions' => $submissions, 'events' => $events, 'actions' => $actions,
                'team_runs' => $teamRuns, 'board_items' => $boardItems, 'equity_points' => $equityPoints, 'retention_days' => (int) config('blackdivision.retention_days')]);
        Agent::all()->first(fn (Agent $agent) => $agent->slug() === 'archivist')?->update(['last_run_at' => now()]);

        $this->info("Pruned {$conversations} conversations, {$submissions} contact submissions, {$events} events, {$actions} actions, {$teamRuns} assignments, {$boardItems} board items, {$equityPoints} equity points.");

        return self::SUCCESS;
    }
}
