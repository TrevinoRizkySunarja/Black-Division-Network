<?php

namespace App\Console\Commands;

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use Illuminate\Console\Command;

/** AVG retention: delete personal data older than the retention period, except what an open action still needs. */
class Prune extends Command
{
    protected $signature = 'blackdivision:prune';

    protected $description = 'Delete chats, contact submissions and events older than the retention period';

    public function handle(): int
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

        $this->info("Pruned {$conversations} conversations, {$submissions} contact submissions, {$events} events, {$actions} actions.");

        return self::SUCCESS;
    }
}
