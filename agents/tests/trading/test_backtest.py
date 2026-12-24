"""The backtest runs the live Desk over fixture candles with an in-memory ledger."""

from decimal import Decimal

import pytest

from blackdivision.core.laravel import PositionRejected
from blackdivision.departments.trading import backtest
from blackdivision.departments.trading.backtest import MemoryLedger, run
from blackdivision.departments.trading.desk_state import Proposal
from blackdivision.departments.trading.models import Candle

from .fakes import at
from .helpers import BASE_TS, candles_from_closes, expand_to_minutes, zigzag_v

FEE = 0.0025


def fixture() -> dict[str, list[Candle]]:
    btc = expand_to_minutes(candles_from_closes([900 + c for c in zigzag_v()]))
    eth = candles_from_closes([2000 + 0.3 * (i % 7) for i in range(len(btc))], step=60)
    return {"BTC/EUR": btc, "ETH/EUR": eth}


def test_backtest_is_deterministic_on_fixture():
    first, second = run(fixture(), FEE), run(fixture(), FEE)
    assert first == second
    assert first.trades > 0  # otherwise this proves nothing


def test_backtest_counts_fees():
    result = run(fixture(), FEE)
    assert result.trades > 0 and result.fees > 0
    assert result.fees == pytest.approx(sum(t.fees for t in result.log))
    assert result.pnl == pytest.approx(sum(t.pnl for t in result.log), abs=0.01 * 2 * result.trades)
    assert run(fixture(), 0.0).pnl > result.pnl  # the fee comes off the result


def test_backtest_drawdown_non_negative():
    result = run(fixture(), FEE)
    assert 0 <= result.max_drawdown < 1
    flat = run({"BTC/EUR": fixture()["BTC/EUR"][:30]}, FEE)
    assert (flat.trades, flat.fees, flat.pnl, flat.max_drawdown) == (0, 0, 0, 0)


def test_backtest_pays_the_spread():
    assert run(fixture(), 0.0, spread=0.002).pnl < run(fixture(), 0.0, spread=0.0).pnl


def test_backtest_sees_no_future_candles():
    """Cutting off the end changes nothing about the trades that were already closed by then."""
    full = fixture()
    cut = {pair: c[:-60] for pair, c in full.items()}
    end = cut["BTC/EUR"][-1].ts
    closed = lambda r: [t for t in r.log if t.closed_at.timestamp() <= end and t.reason != backtest.END]  # noqa: E731
    assert closed(run(full, FEE)) == closed(run(cut, FEE))


def test_backtest_accepts_one_series_and_states_its_assumptions():
    result = run(fixture()["BTC/EUR"], FEE)
    text = " ".join(result.assumptions).lower()
    for word in ("papier", "spread", "fee", "nieuws", "short", "720"):
        assert word in text, word


def test_backtest_books_like_laravel():
    """Fees round up, cash and P&L round down: the same as App\\Services\\Trading\\Ledger."""
    ledger = MemoryLedger(clock=lambda: at(BASE_TS))
    ledger.book_open(Proposal("entry", "BTC/EUR", "long", 2.0, 98.0, None, "r"), 100.0, 0.50001)
    assert ledger.cash == Decimal("9999.49")  # 10000 - 0.5001
    ledger.book_close(1, 110.0, 0.55, "doel")
    trade = ledger.log[0]
    assert (trade.fees, trade.pnl) == (1.0501, 18.9499)
    assert ledger.cash == Decimal("10018.94")


def test_cli_prints_the_assumptions_before_the_results(monkeypatch, capsys):
    async def fake_history(pairs):
        return {pair: fixture()[pair] for pair in pairs}

    monkeypatch.setattr(backtest, "fetch_history", fake_history)
    assert backtest.main(["--pair", "XBTEUR", "--pair", "ETHEUR"]) == 0
    out = capsys.readouterr().out
    assert out.index("Aannames") < out.index("Resultaat")
    assert "Papier, geen echt geld, geen advies" in out
    with pytest.raises(SystemExit):
        backtest.main(["--pair", "DOGEEUR"])


@pytest.mark.parametrize(("size", "stop", "target"), [(1e-9, 98.0, None), (1.0, 101.0, None), (1.0, 98.0, 99.0)])
def test_backtest_ledger_refuses_what_laravel_refuses(size, stop, target):
    ledger = MemoryLedger(clock=lambda: at(BASE_TS))
    with pytest.raises(PositionRejected):
        ledger.book_open(Proposal("entry", "BTC/EUR", "long", size, stop, target, "r"), 100.0, 0.1)
    assert ledger.positions == {} and ledger.cash == Decimal("10000.00")


async def test_backtest_ledger_refuses_a_looser_stop():
    ledger = MemoryLedger(clock=lambda: at(BASE_TS))
    id = ledger.book_open(Proposal("entry", "BTC/EUR", "long", 1.0, 98.0, None, "r"), 100.0, 0.1)
    with pytest.raises(PositionRejected):
        await ledger.move_stop(id, 97.0)
    await ledger.move_stop(id, 100.0)
    assert ledger.positions[id]["stop_price"] == Decimal("100")


def test_backtest_counts_loud_minutes_and_takes_the_spike_rule():
    """The study compares versions of the price-jump rule, so the rule is an argument and its cost is counted."""
    btc = {"BTC/EUR": candles_from_closes([2000 + 0.3 * (i % 7) for i in range(120)], step=60)}
    strict = run(btc, FEE, spike=0.5, spike_minutes=60)  # every candle with enough history counts as a jump
    loose = run(btc, FEE, spike=1000.0, spike_minutes=1)
    assert strict.minutes == loose.minutes == 120
    assert strict.loud_minutes >= 90 and loose.loud_minutes == 0


async def test_the_replay_quotes_the_last_finished_minute_never_the_next():
    rows = [Candle(BASE_TS + 60 * i, 100.0 + i, 100.0 + i, 100.0 + i, 100.0 + i, 1.0) for i in range(3)]
    feed = backtest.ReplayFeed({"BTC/EUR": rows}, 0.0, lambda: at(BASE_TS + 125))  # two minutes are finished
    assert (await feed.quote("BTC/EUR")).mid == 101.0
    assert [c.close for c in await feed.ohlc("BTC/EUR")] == [100.0, 101.0]
