from datetime import date

from blackdivision.departments.trading.rule_study import CURRENT, Outcome, Summary, acceptable, choose, split, summarise


def _summary(variant, loud, drawdown, pnl=0.0) -> Summary:
    return Summary(variant, loud, 10, 5, 1.0, pnl, drawdown)


def test_the_choice_ignores_profit_and_takes_the_strictest_rule_that_passes():
    rows = {CURRENT: _summary(CURRENT, 0.77, 0.02), (4.0, 15): _summary((4.0, 15), 0.22, 0.025, pnl=-50),
            (8.0, 15): _summary((8.0, 15), 0.02, 0.02, pnl=900)}
    assert choose(rows) == (4.0, 15)


def test_a_much_deeper_drawdown_is_refused():
    current = _summary(CURRENT, 0.77, 0.02)
    assert not acceptable(_summary((5.0, 15), 0.1, 0.031), current)
    assert choose({CURRENT: current, (5.0, 15): _summary((5.0, 15), 0.1, 0.031)}) is None


def test_summary_weighs_loud_time_by_minutes_and_keeps_the_worst_drawdown():
    rows = [Outcome(CURRENT, 0, 100, 50, 1, 1, 1.0, 5.0, 0.01), Outcome(CURRENT, 1, 300, 30, 2, 0, 2.0, -9.0, 0.04),
            Outcome(CURRENT, 2, 100, 100, 9, 9, 9.0, 99.0, 0.5)]
    s = summarise(rows, {0, 1})[CURRENT]
    assert (s.loud, s.trades, s.wins, s.fees, s.pnl, s.drawdown) == (0.2, 3, 1, 3.0, -4.0, 0.04)


def test_blocks_are_whole_and_in_order():
    days = [date(2026, 12, d) for d in range(1, 8)]
    assert split(days, 3) == [days[0:3], days[3:6]]
