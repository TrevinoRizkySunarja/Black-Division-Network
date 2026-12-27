<?php

namespace App\Services\Reports\Sections;

use App\Http\Controllers\Owner\TradingController;
use App\Models\AgentEvent;
use App\Models\LabResult;
use App\Models\PaperAccount;
use App\Models\PaperPosition;
use App\Services\Trading\Dec;
use App\Services\Trading\Ledger;
use App\Services\Trading\Pilot;
use App\Services\Trading\StrategyLab;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** What the paper agents did in the last 24 hours. It describes; it never recommends a trade. */
class TradingSection implements ReportSection
{
    public function __construct(private readonly Ledger $ledger, private readonly StrategyLab $lab, private readonly Pilot $pilot) {}

    public function title(): string
    {
        return 'Trading (papier)';
    }

    public function about(): ?string
    {
        return 'trading';
    }

    public function lines(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $desk = $this->desk($from, $to);
        $madeAt = LabResult::query()->value('made_at');
        $pilot = $this->pilot->line($from);
        // A quiet desk only gets a section when the lab or the pilot has something new.
        if ($desk === [] && $pilot === null && ! $madeAt?->between($from, $to)) {
            return [];
        }

        return [
            ...$desk,
            ...($madeAt === null ? [] : ['- Strategielab ('.$this->local($madeAt, 'd-m H:i').'): '.$this->lab->tally()]),
            ...($pilot === null ? [] : ["- {$pilot}"]),
            '',
            TradingController::DISCLAIMER,
        ];
    }

    /** @return list<string> */
    private function desk(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $account = PaperAccount::query()->orderBy('id')->first();
        if ($account === null) {
            return [];
        }

        // Trades count from the last reset; the positions the reset itself closed belong to the time before it.
        $resetInWindow = $account->reset_at !== null && $account->reset_at->greaterThan($from);
        $start = $resetInWindow ? CarbonImmutable::instance($account->reset_at) : $from;
        $closed = $account->positions()->where('status', 'closed')->where('close_reason', '!=', 'reset')
            ->whereBetween('closed_at', [$start, $to])->get();
        $openedStillOpen = $account->positions()->open()->whereBetween('opened_at', [$start, $to])->get();
        $openCount = $account->positions()->open()->count();
        $halts = $this->events('trading.halted', $from, $to);
        $loud = $this->events('trading.news_loud', $from, $to);
        $ran = $account->equityPoints()->whereBetween('at', [$start, $to])->exists();

        if ($closed->isEmpty() && $openCount === 0 && $halts->isEmpty() && $loud->isEmpty() && ! $ran) {
            return [];
        }

        // Without a recent price the computed equity falls back to entry prices and hides an open loss, so the
        // report uses the last equity point the engine stored.
        $stale = $this->ledger->marksStale($account);
        $lastPoint = $stale ? $account->equityPoints()->when($account->reset_at, fn ($q, $reset) => $q->where('at', '>=', $reset))
            ->orderByDesc('at')->orderByDesc('id')->first() : null;
        $equity = $stale ? $lastPoint?->equity : $this->ledger->equity($this->ledger->marks(), $account);
        $baseline = $resetInWindow ? (string) $account->starting_equity : $this->equityAt($account, $from, $to);
        // Fees paid: everything on the trades closed in the window, plus the open fee of new positions still open.
        $fees = $closed->concat($openedStillOpen)->reduce(fn (string $sum, PaperPosition $p) => bcadd($sum, (string) $p->fees, Dec::FEE), '0');

        return [
            ...($equity === null ? ['- Equity: onbekend'] : [
                '- Equity: '.Dec::euro($equity),
                '- P&L 24 uur: '.Dec::euro(bcsub($equity, $baseline, Dec::CASH), true),
                '- P&L totaal: '.Dec::euro(bcsub($equity, (string) $account->starting_equity, Dec::CASH), true),
            ]),
            ...($stale ? ['- '.$this->staleLine($this->ledger->marksAt() ?? $lastPoint?->at, $to)] : []),
            '- '.$this->tradesPerAgent($closed),
            "- Open posities: {$openCount}",
            '- Kosten (fees): '.Dec::euro($fees),
            '- Risk-stop (dagverlies): '.$this->times($halts, fn (AgentEvent $e) => isset($e->payload['until'])
                ? 'tot '.$this->local($e->payload['until'], 'd-m H:i') : null),
            '- Nieuws luid: '.$this->times($loud, fn (AgentEvent $e) => $this->local($e->created_at, 'H:i')),
        ];
    }

    private function staleLine(mixed $since, CarbonImmutable $now): string
    {
        if ($since === null) {
            return 'Nog geen koers ontvangen';
        }

        $format = $this->local($since, 'Y-m-d') === $this->local($now, 'Y-m-d') ? 'H:i' : 'd-m H:i';

        return 'Geen actuele koers sinds '.$this->local($since, $format);
    }

    private function tradesPerAgent(Collection $closed): string
    {
        if ($closed->isEmpty()) {
            return 'Trades: geen gesloten trades';
        }

        $parts = $closed->groupBy('agent')->sortKeys()->map(function (Collection $trades, string $agent) {
            $wins = $trades->filter(fn (PaperPosition $p) => bccomp((string) $p->pnl, '0', Dec::FEE) > 0)->count();

            return sprintf('%s %d (%d winst, %d verlies)', ucfirst($agent), $trades->count(), $wins, $trades->count() - $wins);
        });

        return 'Trades per agent: '.$parts->implode('; ');
    }

    /** Equity 24 hours ago: the last point at or before the window start, else the first one in it, else the start. */
    private function equityAt(PaperAccount $account, CarbonImmutable $from, CarbonImmutable $to): string
    {
        $since = fn ($q) => $account->reset_at ? $q->where('at', '>=', $account->reset_at) : $q;

        $before = $account->equityPoints()->where('at', '<=', $from)->tap($since)->orderByDesc('at')->orderByDesc('id')->first();
        $after = $before ?? $account->equityPoints()->whereBetween('at', [$from, $to])->tap($since)->orderBy('at')->orderBy('id')->first();

        return $after?->equity ?? (string) $account->starting_equity;
    }

    private function events(string $type, CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        return AgentEvent::where('type', $type)->whereBetween('created_at', [$from, $to])->orderBy('id')->get();
    }

    private function times(Collection $events, callable $detail): string
    {
        if ($events->isEmpty()) {
            return 'geen';
        }

        $details = $events->map($detail)->filter()->implode(', ');

        return $events->count().'×'.($details !== '' ? " ({$details})" : '');
    }

    private function local(mixed $at, string $format): string
    {
        return CarbonImmutable::parse($at)->setTimezone(config('blackdivision.timezone'))->format($format);
    }
}
