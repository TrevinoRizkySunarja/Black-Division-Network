<?php

namespace App\Services\Reports;

use App\Models\Action;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\Report;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;
use Carbon\CarbonImmutable;

/** The 07:00 one-page report: written by the Commander agent, with a plain fallback. */
class ReportService
{
    public function __construct(private readonly AgentClient $agents) {}

    public function generate(CarbonImmutable $date): Report
    {
        try {
            $body = $this->agents->report($date);
        } catch (AgentUnavailable) {
            $body = $this->fallback($date);
        }

        return Report::updateOrCreate(['date' => $date->toDateString()], ['body' => $body]);
    }

    public function today(): CarbonImmutable
    {
        return CarbonImmutable::now(config('blackdivision.timezone'))->startOfDay();
    }

    private function fallback(CarbonImmutable $date): string
    {
        $since = now()->subDay();

        return implode("\n", [
            "# Rapport {$date->toDateString()}",
            '',
            '_De agents waren niet bereikbaar; dit is een automatisch overzicht van de laatste 24 uur._',
            '',
            '- Chats: '.Conversation::where('created_at', '>=', $since)->count(),
            '- Overgedragen: '.Conversation::where('status', 'handoff')->where('updated_at', '>=', $since)->count(),
            '- Contactformulieren: '.ContactSubmission::where('form', 'contact')->where('created_at', '>=', $since)->count(),
            '- Wacht op goedkeuring: '.Action::where('status', 'pending')->count(),
        ]);
    }
}
