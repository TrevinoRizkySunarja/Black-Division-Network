<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\PaperAccount;
use App\Models\PaperPosition;
use App\Services\Trading\Dec;
use App\Services\Trading\Ledger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The paper trading desk for the portal and the app. It describes what the paper agents did; it never
 * recommends a trade. Marks, news and Risk come from the engine's snapshot (cached 10 minutes); without
 * one, marks fall back to the entry price and news and risk are null.
 */
class TradingController extends Controller
{
    public const DISCLAIMER = 'Papier, geen echt geld, geen advies';

    private const CLOSED_LIMIT = 50;

    private const CURVE_DAYS = 7;

    public function __construct(private readonly Ledger $ledger) {}

    public function show(): JsonResponse
    {
        return response()->json($this->overview($this->ledger->account()));
    }

    /** Closes everything at the last mark, back to 10,000. Nothing is deleted. */
    public function reset(Request $request): JsonResponse
    {
        return response()->json($this->overview($this->ledger->reset($request->user())));
    }

    private function overview(PaperAccount $account): array
    {
        $snapshot = $this->ledger->snapshot();
        $marks = $snapshot['marks'] ?? [];
        $equity = $this->ledger->equity($marks, $account);
        $since = $account->reset_at;
        $curveFrom = now()->subDays(self::CURVE_DAYS);
        if ($since !== null && $since->greaterThan($curveFrom)) {
            $curveFrom = $since;
        }

        return [
            'account' => [
                'currency' => $account->currency,
                'starting_equity' => $account->starting_equity,
                'cash' => $account->cash,
                'equity' => $equity,
                'pnl_today' => Dec::money(bcsub($equity, $this->ledger->dayStartEquity($account), Dec::CASH)),
                'pnl_total' => Dec::money(bcsub($equity, $account->starting_equity, Dec::CASH)),
                'halted_until' => $account->isHalted() ? $account->halted_until->toJSON() : null,
            ],
            'positions_open' => $account->positions()->open()->orderBy('id')->get()
                ->map(fn (PaperPosition $p) => $this->position($p) + [
                    'mark_price' => $this->ledger->markFor($p, $marks),
                    'unrealised_pnl' => $this->ledger->unrealised($p, $marks),
                ])->all(),
            'positions_closed' => $account->positions()
                ->where('status', 'closed')
                // Positions the reset itself closed belong to the period before it.
                ->when($since, fn ($q) => $q->where('closed_at', '>=', $since)->where('close_reason', '!=', 'reset'))
                ->orderByDesc('closed_at')->orderByDesc('id')
                ->limit(self::CLOSED_LIMIT)
                ->get()
                ->map(fn (PaperPosition $p) => $this->position($p) + [
                    'exit_price' => $p->exit_price,
                    'pnl' => Dec::money((string) $p->pnl),
                    'close_reason' => $p->close_reason,
                    'closed_at' => $p->closed_at?->toJSON(),
                ])->all(),
            'equity_curve' => $account->equityPoints()
                ->where('at', '>=', $curveFrom)
                ->orderBy('at')->orderBy('id')
                ->get()
                ->map(fn ($point) => ['at' => $point->at->toJSON(), 'equity' => $point->equity])
                ->all(),
            // Stale: the equity and the open P&L above may hide a loss, so the screens must warn.
            'marks_at' => $this->ledger->marksAt()?->toJSON(),
            'marks_stale' => $this->ledger->marksStale($account),
            'news' => $snapshot['news'] ?? null,
            'risk' => isset($snapshot['risk']) ? [
                'daily_loss_used' => $snapshot['risk']['daily_loss_used'],
                'daily_loss_limit' => Ledger::DAILY_LOSS_LIMIT,
                'exposure' => $snapshot['risk']['exposure'],
                'exposure_cap' => Ledger::EXPOSURE_CAP,
            ] : null,
            // `locked`: Risk and News cannot be switched off (spec decision 5), so the switch shows greyed out.
            'agents' => Agent::query()
                ->whereHas('department', fn ($q) => $q->where('key', 'trading'))
                ->orderBy('sort')->orderBy('id')
                ->get()
                ->map(fn (Agent $a) => ['key' => $a->key, 'name' => $a->name, 'enabled' => $a->enabled, 'locked' => $a->locked])
                ->all(),
            'disclaimer' => self::DISCLAIMER,
        ];
    }

    /** Position fields with money as 2-decimal strings; prices and sizes keep 8 decimals. */
    private function position(PaperPosition $position): array
    {
        return ['fees' => Dec::money((string) $position->fees)] + $position->summary();
    }
}
