"""The report of one test in Dutch markdown: what was tested, what came out, how sure that is, and what it does not say."""

from datetime import datetime

from ..backtest import DISCLAIMER
from ..desk_state import nl
from ..feed import STOCK_TOKENS
from .evidence import MIN_TRADES, VERDICTS
from .run import SIDE_NAMES
from .simulate import Costs
from .strategies import described

LENGTHS = {"5m": "5 minuten", "15m": "15 minuten", "1h": "1 uur", "4h": "4 uur", "1d": "1 dag"}


def _pct(value: float, digits: int = 2) -> str:
    return nl(value * 100, digits) + "%"


def _day(iso: str) -> str:
    return f"{datetime.fromisoformat(iso):%d-%m-%Y}"


def report_text(r: dict, costs: Costs, own_params: bool) -> str:
    params = described(r["params"])
    more = r["net_return"] - r["benchmark_return"]
    lines = [
        f"# Test: {r['name']} op {r['pair']}", "", f"**{DISCLAIMER}.** Een test op oude koersen belooft niets over nieuwe.", "",
        "## Uitkomst", "", f"**{VERDICTS[r['verdict']]}.** {r['why']}", "",
        "| | Deze regel | Kopen en vasthouden |", "| --- | --- | --- |",
        f"| Resultaat na kosten | {_pct(r['net_return'])} | {_pct(r['benchmark_return'])} |",
        f"| Diepste daling | {_pct(r['max_drawdown'])} | {_pct(r['benchmark_drawdown'])} |", "",
        f"- Trades: {r['trades']}" + (f", waarvan {_pct(r['win_rate'], 0)} met winst." if r["win_rate"] is not None else "."),
    ]
    if r["mean_trade"] is not None:
        lines.append(f"- Gemiddelde trade: {_pct(r['mean_trade'])}" + (
            f", met een marge van {_pct(r['interval'][0])} tot {_pct(r['interval'][1])} (90%)." if r["interval"] else ". Eén trade heeft geen marge."))
    lines.append(f"- Verschil met vasthouden: {nl(more * 100, 2)} procentpunt." + (
        " De markt daalde, dus niets doen hielp al." if more > 0 and r["benchmark_return"] < 0 else ""))
    lines += [
        "", "## Wat er is getest", "",
        f"- Regel: {r['rule']}",
        f"- Markt: {r['pair']}, candles van {LENGTHS[r['timeframe']]}, {SIDE_NAMES[r['side']]}.",
        f"- Periode: {_day(r['from'])} tot {_day(r['to'])}.",
        f"- Instellingen: {params or 'vast'}. " + ("Die zijn vooraf opgegeven, er is niets gekozen." if own_params else
                                                   f"Gekozen uit {r['combinations']} combinaties, steeds op candles van vóór de test. Dit zijn de laatste."),
        f"- Kosten: {_pct(costs.fee)} per kant en de halve spread van {_pct(costs.spread)}, op elke koop en verkoop.",
        "- Een signaal komt van een gesloten candle. De koop of verkoop gebeurt op de volgende opening.",
        "", "## Wat dit niet zegt", "",
        f"- Onder de {MIN_TRADES} trades is er geen oordeel mogelijk. Dat is een uitkomst, geen fout.",
        "- Eén markt en één periode. In een andere periode kan het anders uitpakken.",
        "- Wie veel regels test, vindt er altijd een die er goed uitziet. Tel ook de tests mee die je niet laat zien.",
        "- De test rekent met de hele rekening per trade en zonder vertraging of mislukte orders.",
    ]
    if r["side"] == "long_short":
        lines.append("- Short is gesimuleerd, zonder de rente die een beurs daarvoor vraagt. Het lijkt dus beter dan het is.")
    if r["pair"] in STOCK_TOKENS:
        lines.append("- Dit is een aandelen-token, geen aandeel. Buiten de Amerikaanse beurstijden is er weinig handel. Het verschil tussen euro en dollar telt niet mee.")
    lines += ["", "Dit verslag zegt wat er gebeurde. Het zegt niet wat iemand moet doen."]
    return "\n".join(lines) + "\n"
