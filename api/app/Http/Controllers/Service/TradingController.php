<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Http\Requests\Service\OpenPositionRequest;
use App\Http\Requests\Service\UpdatePositionRequest;
use App\Models\PaperPosition;
use App\Services\Trading\Ledger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

/** The paper ledger as the trading engine sees it. Fake money only; nothing here reaches an exchange. */
class TradingController extends Controller
{
    public function __construct(private readonly Ledger $ledger) {}

    public function state(): JsonResponse
    {
        $account = $this->ledger->account();

        return response()->json([
            'account' => [
                'id' => $account->id,
                'currency' => $account->currency,
                'starting_equity' => $account->starting_equity,
                'cash' => $account->cash,
                'day_start_equity' => $this->ledger->dayStartEquity($account),
                'halted' => $account->isHalted(),
                'halted_until' => $account->isHalted() ? $account->halted_until->toJSON() : null,
                'reset_at' => $account->reset_at?->toJSON(),
            ],
            'positions_open' => $account->positions()->open()->orderBy('id')->get()
                ->map(fn (PaperPosition $p) => $p->summary())->all(),
        ]);
    }

    public function open(OpenPositionRequest $request): JsonResponse
    {
        $position = $this->ledger->open($request->validated());

        return response()->json(['id' => $position->id], 201);
    }

    public function update(UpdatePositionRequest $request, int $id): JsonResponse
    {
        $position = PaperPosition::findOrFail($id);
        $data = $request->validated();

        $position = $request->closes()
            ? $this->ledger->close($position, $data['exit_price'], $data['fee'], $data['reason'], $data['agent'] ?? null)
            : $this->ledger->moveStop($position, $data['stop_price'], $data['agent'] ?? null, $data['reason'] ?? null);

        return response()->json(['data' => $position->summary() + [
            'status' => $position->status,
            'exit_price' => $position->exit_price,
            'pnl' => $position->pnl,
            'close_reason' => $position->close_reason,
            'closed_at' => $position->closed_at?->toJSON(),
        ]]);
    }

    public function equity(Request $request): JsonResponse
    {
        $data = $request->validate(['equity' => ['required', 'numeric', 'min:0', 'max:1000000000000']]);
        $point = $this->ledger->recordEquity($data['equity']);

        return response()->json(['data' => ['at' => $point->at->toJSON(), 'equity' => $point->equity]], 201);
    }

    public function halt(Request $request): JsonResponse
    {
        $data = $request->validate([
            'until' => ['required', 'date', 'after:now'],
            'reason' => ['required', 'string', 'max:500'],
            'agent' => ['nullable', 'string', 'max:50', 'regex:/^[a-z0-9_-]+$/'],
            // account.reset_at from the state this tick started with; null there means "never reset".
            'reset_at' => ['nullable', 'date'],
        ]);
        $tickReset = array_key_exists('reset_at', $data)
            ? ($data['reset_at'] === null ? null : Carbon::parse($data['reset_at']))
            : false;
        $account = $this->ledger->halt(Carbon::parse($data['until']), $data['reason'], $data['agent'] ?? 'risk', $tickReset);
        $current = $account ?? $this->ledger->account();

        return response()->json(['data' => [
            'halted_until' => $current->isHalted() ? $current->halted_until->toJSON() : null,
            'ignored' => $account === null,
        ]]);
    }

    public function snapshot(Request $request): JsonResponse
    {
        $data = $request->validate([
            'marks' => ['required', 'array', 'min:1', 'array:'.implode(',', PaperPosition::PAIRS)],
            'marks.*' => ['required', 'numeric', 'min:'.PaperPosition::MIN_DECIMAL, 'max:1000000000'],
            'marks_at' => ['nullable', 'date'], // time of the oldest quote
            'news' => ['nullable', 'array'],
            'news.state' => ['required_with:news', Rule::in(['quiet', 'loud'])],
            'news.since' => ['nullable', 'date'],
            'news.reason' => ['nullable', 'string', 'max:300'],
            'news.headlines' => ['nullable', 'array', 'max:20'],
            'news.headlines.*.title' => ['required', 'string', 'max:300'],
            // Shown as links in the portal: only http(s), never javascript: or data:.
            'news.headlines.*.url' => ['nullable', 'string', 'max:500', 'url:http,https'],
            'news.headlines.*.at' => ['nullable', 'date'],
            'risk' => ['nullable', 'array'],
            'risk.daily_loss_used' => ['required_with:risk', 'numeric', 'min:0', 'max:100'],
            'risk.exposure' => ['required_with:risk', 'numeric', 'min:0', 'max:100'],
        ]);

        $this->ledger->storeSnapshot($data);

        return response()->json(['ok' => true]);
    }
}
