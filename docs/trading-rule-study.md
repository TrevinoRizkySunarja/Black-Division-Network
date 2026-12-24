# The price-jump rule: 30-day study (24 December 2026)

Papier, geen echt geld, geen advies.

**Question.** After a sudden BTC price jump the desk opened nothing for 60 minutes. That locked it most of the
day. What happens when the rule is more lenient?

**Method.**

- 1-minute candles of BTC/EUR and ETH/EUR from 23 November to 22 December 2026, rebuilt from Kraken's public
  trades (`history.py`).
- 15 blocks of 2 days. Every block starts with a fresh €10,000 and runs the live desk code.
- Fee 0.25% per side, spread 0.05%.
- The bar was set before looking at the results: locked at most 25% of the time, with a worst drawdown at most
  1 percentage point deeper than the old rule. The first 20 days choose, the last 10 days check.
- There is no archive of headlines, so only the price-jump part is tested.

**Result.**

| Rule | Locked | Trades | Fees | Result | Worst drawdown |
| --- | --- | --- | --- | --- | --- |
| *First 20 days* | | | | | |
| 3×, 60 min (old) | 78.3% | 35 | €701 | −€528 | 1.2% |
| **3×, 30 min (now)** | 56.2% | 115 | €2,375 | −€2,367 | 4.8% |
| 4×, 15 min | 19.9% | 203 | €4,234 | −€4,027 | 5.4% |
| 8×, 15 min | 4.2% | 241 | €5,034 | −€4,941 | 6.2% |
| *Last 10 days* | | | | | |
| 3×, 60 min (old) | 83.5% | 8 | €178 | −€239 | 1.2% |
| **3×, 30 min (now)** | 63.0% | 41 | €880 | −€1,000 | 3.0% |
| 4×, 15 min | 25.0% | 102 | €2,041 | −€2,242 | 6.2% |
| 8×, 15 min | 6.3% | 126 | €2,532 | −€2,528 | 6.4% |

Results are added up over the blocks, so they are not the loss of one account.

**What it means.**

- No version met the bar. Every looser rule had a deeper drawdown.
- The loss is almost exactly the fees. Before fees the entry signal ends up around zero, so it has no edge at
  this fee. The strict rule hid that by hardly trading.
- Trevino chose a more lenient rule anyway, to see the paper desk work. It is fake money, so the smallest
  step was taken: 60 to 30 minutes. `TRADING_SPIKE_MINUTES=60` brings the old rule back.
- 30 days in one market say little about other months.

**Next question, not answered here.** Should Entry get a cost gate like the Scalper has: only trade when the
expected move is several times the fees?

Run it again: `python -m blackdivision.departments.trading.history --days 30`, then
`python -m blackdivision.departments.trading.rule_study --days 30`.
