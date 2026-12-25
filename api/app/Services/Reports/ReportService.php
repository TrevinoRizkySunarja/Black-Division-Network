<?php

namespace App\Services\Reports;

use App\Http\Controllers\Owner\TradingController;
use App\Models\Action;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\Report;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;
use App\Services\Reports\Sections\ArchiveSection;
use App\Services\Reports\Sections\CompanySection;
use App\Services\Reports\Sections\ReportSection;
use App\Services\Reports\Sections\TeamRunsSection;
use App\Services\Reports\Sections\TradingSection;
use Carbon\CarbonImmutable;
use Throwable;

/**
 * The 07:00 one-page report: written by the Commander agent, with a plain fallback. Laravel then appends
 * fixed sections it builds itself (Opdrachten, Trading (papier), Bedrijf, Archief), so the paper-trading disclaimer is
 * always there. A section with nothing to report is left out.
 */
class ReportService
{
    /** @var list<ReportSection> */
    private array $sections;

    public function __construct(
        private readonly AgentClient $agents,
        TeamRunsSection $runs,
        TradingSection $trading,
        CompanySection $company,
        ArchiveSection $archive,
    ) {
        $this->sections = [$runs, $trading, $company, $archive];
    }

    public function generate(CarbonImmutable $date): Report
    {
        try {
            $body = $this->agents->report($date);
        } catch (AgentUnavailable) {
            $body = $this->fallback($date);
        }

        $to = CarbonImmutable::now();
        $sections = $this->sections($to->subDay(), $to);
        if ($sections !== '') {
            $body = rtrim($body)."\n\n".$sections;
        }

        return Report::updateOrCreate(['date' => $date->toDateString()], ['body' => $body]);
    }

    /** The fixed sections over the same 24 hours as the fallback. */
    private function sections(CarbonImmutable $from, CarbonImmutable $to): string
    {
        $parts = [];
        foreach ($this->sections as $section) {
            try {
                $lines = $section->lines($from, $to);
            } catch (Throwable $e) {
                // One broken section must not cost the owner the whole report.
                report($e);
                $lines = ['Dit onderdeel kon niet worden gemaakt.'];
                if ($section instanceof TradingSection) {
                    array_push($lines, '', TradingController::DISCLAIMER);
                }
            }
            if ($lines !== []) {
                $parts[] = "## {$section->title()}\n\n".implode("\n", $lines);
            }
        }

        return implode("\n\n", $parts);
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
