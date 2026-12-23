<?php

namespace App\Services\Trading;

use App\Models\AgentEvent;
use App\Models\PaperAccount;
use App\Models\PaperEquityPoint;
use App\Models\PaperPosition;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RoundingMode;

/**
 * The paper trading ledger. Python picks the fill price (bid/ask) and the fee; every sum is done here, in
 * bcmath, so the books never depend on float rounding.
 *
 * - open:  cash -= fee_open
 * - close: gross = (exit - entry) * size for a long, (entry - exit) * size for a short;
 *          cash += gross - fee_close; pnl = gross - fee_open - fee_close
 * - shorts are P&L-only (margin-style): no sale proceeds are credited and no collateral is held
 * - equity = cash + the unrealised P&L of the open positions at the snapshot marks
 *
 * Rounding never flatters the account: fees round up, booked cash and P&L round down.
 */
class Ledger
{
    public const STARTING_EQUITY = '10000.00';

    public const SNAPSHOT_KEY = 'trading.snapshot';

    public const SNAPSHOT_MINUTES = 10;

    /** The last news state seen in a snapshot, kept without expiry so a change is logged exactly once. */
    public const NEWS_STATE_KEY = 'trading.news_state';

    public const DAILY_LOSS_LIMIT = 0.03;

    public const EXPOSURE_CAP = 0.5;

    public function account(): PaperAccount
    {
        return PaperAccount::query()->orderBy('id')->first()
            ?? PaperAccount::create([
                'name' => 'Papier',
                'currency' => 'EUR',
                'starting_equity' => self::STARTING_EQUITY,
                'cash' => self::STARTING_EQUITY,
            ]);
    }

    /**
     * @param  array{agent:string, pair:string, side:string, size:mixed, entry_price:mixed, stop_price:mixed, target_price?:mixed, fee:mixed, reason:string}  $data
     */
    public function open(array $data): PaperPosition
    {
        $long = $data['side'] === 'long';
        $entry = Dec::of($data['entry_price'], Dec::PRICE);
        $stop = Dec::of($data['stop_price'], Dec::PRICE);
        $target = isset($data['target_price']) ? Dec::of($data['target_price'], Dec::PRICE) : null;
        $fee = Dec::of($data['fee'], Dec::FEE, RoundingMode::PositiveInfinity);

        // The stop limits the loss, so it sits on the losing side of the entry; a target on the wrong side
        // would close at once.
        if (bccomp($stop, $entry, Dec::PRICE) !== ($long ? -1 : 1)) {
            throw ValidationException::withMessages(['stop_price' => $long ? 'A long needs a stop below the entry.' : 'A short needs a stop above the entry.']);
        }
        if ($target !== null && bccomp($target, $entry, Dec::PRICE) !== ($long ? 1 : -1)) {
            throw ValidationException::withMessages(['target_price' => $long ? 'A long needs a target above the entry.' : 'A short needs a target below the entry.']);
        }

        return DB::transaction(function () use ($data, $entry, $stop, $target, $fee) {
            $account = $this->lockedAccount();
            if ($account->isHalted()) {
                throw new AccountHalted($account->halted_until);
            }

            $position = $account->positions()->create([
                'pair' => $data['pair'],
                'side' => $data['side'],
                'agent' => $data['agent'],
                'size' => Dec::of($data['size'], Dec::PRICE),
                'entry_price' => $entry,
                'stop_price' => $stop,
                'target_price' => $target,
                'fees' => $fee,
                'status' => 'open',
                'open_reason' => $data['reason'],
                'opened_at' => now(),
            ]);

            $account->cash = $this->book(bcsub($account->cash, $fee, Dec::WORK));
            $account->save();

            AgentEvent::record($position->agent, 'trading.opened',
                ucfirst($position->side)." {$position->pair} geopend ({$position->size} @ {$position->entry_price}, stop {$position->stop_price}): {$position->open_reason}",
                ['position_id' => $position->id, 'pair' => $position->pair, 'side' => $position->side, 'size' => $position->size,
                    'entry_price' => $position->entry_price, 'stop_price' => $position->stop_price, 'fee' => $fee]);

            return $position;
        });
    }

    /** Stops only ever tighten (move towards the price). */
    public function moveStop(PaperPosition $position, mixed $stop, ?string $agent = null, ?string $reason = null): PaperPosition
    {
        $stop = Dec::of($stop, Dec::PRICE);

        return DB::transaction(function () use ($position, $stop, $agent, $reason) {
            $position = PaperPosition::findOrFail($position->id);
            if ($position->status !== 'open') {
                throw new PositionNotOpen;
            }

            $direction = bccomp($stop, $position->stop_price, Dec::PRICE);
            if ($direction !== 0 && $direction !== ($position->isLong() ? 1 : -1)) {
                throw ValidationException::withMessages(['stop_price' => 'A stop may only move towards the price.']);
            }

            $claimed = PaperPosition::whereKey($position->id)->where('status', 'open')
                ->update(['stop_price' => $stop, 'updated_at' => now()]);
            if ($claimed !== 1) {
                throw new PositionNotOpen;
            }

            $position->refresh();
            AgentEvent::record($agent ?? 'risk', 'trading.stop_moved',
                "Stop van #{$position->id} {$position->pair} naar {$position->stop_price}".($reason ? ": {$reason}" : ''),
                ['position_id' => $position->id, 'pair' => $position->pair, 'stop_price' => $position->stop_price, 'reason' => $reason]);

            return $position;
        });
    }

    public function close(PaperPosition $position, mixed $exit, mixed $fee, string $reason, ?string $agent = null): PaperPosition
    {
        return DB::transaction(function () use ($position, $exit, $fee, $reason, $agent) {
            $position = $this->settle($position, Dec::of($exit, Dec::PRICE), Dec::of($fee, Dec::FEE, RoundingMode::PositiveInfinity), $reason);

            AgentEvent::record($agent ?? $position->agent, 'trading.closed',
                "Positie #{$position->id} {$position->pair} gesloten: {$reason} (P&L {$position->pnl})",
                ['position_id' => $position->id, 'pair' => $position->pair, 'side' => $position->side, 'agent' => $position->agent,
                    'exit_price' => $position->exit_price, 'fees' => $position->fees, 'pnl' => $position->pnl, 'reason' => $reason]);

            return $position;
        });
    }

    /**
     * Back to the starting money. Open positions close at the snapshot mark (entry price without one), with
     * no fee and reason "reset". Nothing is deleted: totals, the trade log and the equity curve count from
     * reset_at, and the older rows stay for the audit trail.
     */
    public function reset(?User $by = null): PaperAccount
    {
        $marks = $this->marks();

        return DB::transaction(function () use ($marks, $by) {
            $account = $this->lockedAccount();
            $closed = [];
            foreach ($account->positions()->open()->orderBy('id')->get() as $position) {
                $this->settle($position, $this->markFor($position, $marks), '0', 'reset');
                $closed[] = $position->id;
            }

            $account = $this->lockedAccount();
            $account->fill([
                'starting_equity' => self::STARTING_EQUITY,
                'cash' => self::STARTING_EQUITY,
                'halted_until' => null,
                'reset_at' => now(),
            ])->save();

            AgentEvent::record('owner', 'trading.reset',
                'Papieren account teruggezet naar € 10.000; '.count($closed).' open '.(count($closed) === 1 ? 'positie' : 'posities').' gesloten.',
                ['closed_position_ids' => $closed, 'user_id' => $by?->id]);

            return $account;
        });
    }

    public function halt(CarbonInterface $until, string $reason, string $agent = 'risk'): PaperAccount
    {
        return DB::transaction(function () use ($until, $reason, $agent) {
            $account = $this->lockedAccount();
            // Stored in UTC: Eloquent writes the wall-clock time and would drop an offset such as +01:00.
            $account->halted_until = CarbonImmutable::instance($until)->utc();
            $account->save();

            $local = $until->copy()->setTimezone(config('blackdivision.timezone'))->format('Y-m-d H:i');
            AgentEvent::record($agent, 'trading.halted', "Nieuwe trades gestopt tot {$local}: {$reason}",
                ['until' => $account->halted_until->toJSON(), 'reason' => $reason]);

            return $account;
        });
    }

    public function recordEquity(mixed $equity): PaperEquityPoint
    {
        return PaperEquityPoint::create([
            'account_id' => $this->account()->id,
            'at' => now(),
            'equity' => Dec::of($equity, Dec::CASH),
        ]);
    }

    /** Cash plus the unrealised P&L of every open position, as money with 2 decimals. */
    public function equity(array $marks, ?PaperAccount $account = null): string
    {
        $account ??= $this->account();
        $total = (string) $account->cash;

        foreach ($account->positions()->open()->get() as $position) {
            $total = bcadd($total, $this->gross($position, $this->markFor($position, $marks)), Dec::WORK);
        }

        return Dec::money($total);
    }

    /** The mark of the snapshot, or the entry price when there is none for this pair. */
    public function markFor(PaperPosition $position, array $marks): string
    {
        $mark = $marks[$position->pair] ?? null;

        return $mark === null ? (string) $position->entry_price : Dec::of($mark, Dec::PRICE);
    }

    /** Unrealised P&L at the mark, before the close fee, as money with 2 decimals. */
    public function unrealised(PaperPosition $position, array $marks): string
    {
        return Dec::money($this->gross($position, $this->markFor($position, $marks)));
    }

    /**
     * Equity at the start of today (Europe/Amsterdam): the first point since midnight, else the last point
     * before it, else the starting equity. Points before the last reset never count, and on the day of a
     * reset the day starts at the starting equity: a tick that was running can still post its old equity.
     */
    public function dayStartEquity(PaperAccount $account): string
    {
        $dayStart = CarbonImmutable::now(config('blackdivision.timezone'))->startOfDay()->utc();
        $reset = $account->reset_at;
        if ($reset !== null && $reset->greaterThan($dayStart)) {
            return (string) $account->starting_equity;
        }

        $first = $account->equityPoints()->where('at', '>=', $dayStart)->orderBy('at')->orderBy('id')->first();
        $before = $first ?? $account->equityPoints()
            ->where('at', '<', $dayStart)
            ->when($reset, fn ($q) => $q->where('at', '>=', $reset))
            ->orderByDesc('at')->orderByDesc('id')->first();

        return $before?->equity ?? (string) $account->starting_equity;
    }

    /**
     * Caches the engine's snapshot for 10 minutes. Only the validated fields are kept. A change of the news
     * state is logged once as trading.news_loud / trading.news_quiet.
     *
     * @param  array{marks:array<string,mixed>, news?:array|null, risk?:array|null}  $data
     */
    public function storeSnapshot(array $data): array
    {
        $news = empty($data['news']) ? null : $data['news'];
        $risk = empty($data['risk']) ? null : $data['risk'];

        $snapshot = [
            'at' => now()->toJSON(),
            'marks' => array_map(fn ($price) => Dec::of($price, Dec::PRICE), $data['marks']),
            'news' => $news === null ? null : [
                'state' => $news['state'],
                'since' => isset($news['since']) ? Carbon::parse($news['since'])->toJSON() : null,
                'headlines' => array_map(fn (array $h) => [
                    'title' => $h['title'],
                    'url' => $h['url'] ?? null,
                    'at' => isset($h['at']) ? Carbon::parse($h['at'])->toJSON() : null,
                ], array_slice($news['headlines'] ?? [], 0, 5)),
            ],
            'risk' => $risk === null ? null : [
                'daily_loss_used' => (float) $risk['daily_loss_used'],
                'exposure' => (float) $risk['exposure'],
            ],
        ];

        Cache::put(self::SNAPSHOT_KEY, $snapshot, now()->addMinutes(self::SNAPSHOT_MINUTES));

        if ($snapshot['news'] !== null) {
            $this->logNewsChange($snapshot['news'], $news['reason'] ?? null);
        }

        return $snapshot;
    }

    public function snapshot(): ?array
    {
        return Cache::get(self::SNAPSHOT_KEY);
    }

    /** @return array<string,string> pair => mark; empty without a snapshot */
    public function marks(): array
    {
        return $this->snapshot()['marks'] ?? [];
    }

    /** Closes a position at a price and books it. Throws PositionNotOpen when it was closed already. */
    protected function settle(PaperPosition $position, string $exit, string $fee, string $reason): PaperPosition
    {
        $position = PaperPosition::findOrFail($position->id);
        $gross = $this->gross($position, $exit);
        $pnl = $this->book(bcsub(bcsub($gross, $position->fees, Dec::WORK), $fee, Dec::WORK), Dec::FEE);

        // Claim with one conditional UPDATE: a second close (Risk and Exit in one tick, or a reset) gets 409.
        $claimed = PaperPosition::whereKey($position->id)->where('status', 'open')->update([
            'status' => 'closed',
            'exit_price' => $exit,
            'fees' => bcadd($position->fees, $fee, Dec::FEE),
            'pnl' => $pnl,
            'close_reason' => $reason,
            'closed_at' => now(),
            'updated_at' => now(),
        ]);
        if ($claimed !== 1) {
            throw new PositionNotOpen;
        }

        $account = $this->lockedAccount();
        $account->cash = $this->book(bcadd($account->cash, bcsub($gross, $fee, Dec::WORK), Dec::WORK));
        $account->save();

        return $position->refresh();
    }

    protected function lockedAccount(): PaperAccount
    {
        return PaperAccount::whereKey($this->account()->id)->lockForUpdate()->firstOrFail();
    }

    /** Gross P&L at a price, unrounded. */
    private function gross(PaperPosition $position, string $price): string
    {
        $move = $position->isLong()
            ? bcsub($price, $position->entry_price, Dec::WORK)
            : bcsub($position->entry_price, $price, Dec::WORK);

        return bcmul($move, $position->size, Dec::WORK);
    }

    /** Books an amount: rounded down, so rounding never makes paper results look better. */
    private function book(string $amount, int $scale = Dec::CASH): string
    {
        return Dec::of($amount, $scale, RoundingMode::NegativeInfinity);
    }

    /** `$reason` is the engine's real cause (a headline or a price spike); older clients only send headlines. */
    private function logNewsChange(array $news, ?string $reason): void
    {
        $previous = Cache::get(self::NEWS_STATE_KEY, 'quiet');
        if ($news['state'] === $previous) {
            return;
        }

        $headline = $news['headlines'][0]['title'] ?? null;
        $summary = $news['state'] === 'loud'
            ? 'Nieuws luid: '.($reason ?? $headline ?? 'grote koersuitslag').'. Geen nieuwe trades tot het weer rustig is.'
            : 'Nieuws weer rustig.';

        AgentEvent::record('news', "trading.news_{$news['state']}", $summary,
            ['reason' => $reason, 'headline' => $headline, 'since' => $news['since']]);
        Cache::forever(self::NEWS_STATE_KEY, $news['state']);
    }
}
