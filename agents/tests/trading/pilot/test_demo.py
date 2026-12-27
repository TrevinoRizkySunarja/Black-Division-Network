"""The trial runs for the site, and the command line."""

import json

import pytest

from blackdivision.departments.trading.backtest import DISCLAIMER
from blackdivision.departments.trading.lab.plays import DATA
from blackdivision.departments.trading.pilot import __main__ as cli
from blackdivision.departments.trading.pilot.demo import settings, trimmed
from blackdivision.departments.trading.pilot.settings import RISK, PilotSettings
from blackdivision.departments.trading.pilot.trial import run

from .helpers import check_report, world


def test_a_cut_report_is_still_a_report():
    s = PilotSettings(markets=("BTC/EUR",))
    r = run(s, world("demo", s, 420))
    small = trimmed(r)
    assert len(small["trades"]) <= 12 and len(small["equity_curve"]) <= 120 and small["equity_curve"][-1][0] == r["equity_curve"][-1][0]
    assert {k: small[k] for k in ("net_return", "trades_count", "max_drawdown")} == {k: r[k] for k in ("net_return", "trades_count", "max_drawdown")}
    check_report(small, s)


def test_the_file_on_the_site_holds_every_run_as_it_came_out():
    path = DATA / "pilot-demo.json"
    if not path.exists():
        pytest.skip("web/src/trading3d/data/pilot-demo.json is not there")
    data = json.loads(path.read_text(encoding="utf-8"))
    assert path.stat().st_size <= 300_000 and data["disclaimer"] == DISCLAIMER
    assert {(r["risk"], r["style"], r["adjust"]) for r in data["runs"]} == {(k, s, a) for k in RISK for s in ("swing", "position") for a in (True, False)}
    for r in data["runs"]:
        check_report(r["report"], settings(r["risk"], r["style"], r["adjust"]))


def test_the_command_line(monkeypatch, capsys):
    async def load(s):
        return world("cli", s, 420)

    monkeypatch.setattr(cli, "load", load)
    assert cli.main(["trial", "--markets", "BTC/EUR", "--risk", "voorzichtig"]) == 0
    text = capsys.readouterr().out
    assert DISCLAIMER in text and "Vasthouden" in text and "Bewijs" in text and "\u2014" not in text
    assert cli.main(["trial", "--markets", "BTC/EUR", "--json"]) == 0
    check_report(json.loads(capsys.readouterr().out), PilotSettings(markets=("BTC/EUR",), **RISK["gewoon"]))
    assert cli.main(["trial", "--rules", "opening_range"]) == 1 and "--style day" in capsys.readouterr().err
    assert cli.main(["instructions"]) == 0 and "Wat je nooit doet" in capsys.readouterr().out
