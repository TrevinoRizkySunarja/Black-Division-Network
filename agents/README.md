# agents

The agent team of Black Division: a FastAPI service that Laravel (`api/`) talks to with a shared token. The contract is in
[docs/api-contract.md](../docs/api-contract.md); how to install everything is in the [main README](../README.md).

```
.venv\Scripts\uvicorn blackdivision.app:create_app --factory --port 8100   # one worker, never more
.venv\Scripts\pytest
```

| Folder in `src/blackdivision` | What it does |
| --- | --- |
| `core/` | Settings, the client for Laravel, the language model behind one interface (`fake` by default), the knowledge base |
| `departments/customer/` | Tracker, Predictor and Commander: chat, contact form, morning report |
| `departments/teams/` | Assignments for a department team |
| `departments/trading/` | Everything below. Paper only |

## Trading

Papier, geen echt geld, geen advies. There is no order code, no account and no key. Every request to a market goes through
`netguard.py`, which can only do GET on Kraken's public data and on the news feeds from the settings.

| Part | Where | What it does |
| --- | --- | --- |
| Desk | `loop.py`, `engine.py`, ... | Six agents that follow one fixed rule every minute |
| Lab | `lab/` | 14 rules on candles they have not seen, with costs and a verdict |
| Candles | `candles.py` | Finds 31 candle patterns and counts what happened after them |
| Pilot | `pilot/` | The agent that runs itself inside your settings, looks back and adjusts |
| Jobs | `jobs.py` | Trial runs and tests that somebody asks for in the portal |

Markets: BTC/EUR and ETH/EUR, and five stock tokens (Apple, Nvidia, Tesla, S&P 500, Nasdaq-100). A token follows a share or a fund;
it is not a share. The difference between euro and dollar is left out.

### The Pilot

Set it once, then it goes round: **look** (closed candles only), **choose** (the rule that did best after costs on the last 240
candles), **trade** (fake money, always a stop), **look back** (every day or week) and **adjust** (at most two changes).

```
python -m blackdivision.departments.trading.pilot trial --style swing --risk gewoon                 # over real past prices
python -m blackdivision.departments.trading.pilot trial --style day --markets BTC/EUR --json        # the whole report
python -m blackdivision.departments.trading.pilot instructions                                      # what it is told to do
```

**Its instructions are in [`pilot/INSTRUCTIONS.md`](src/blackdivision/departments/trading/pilot/INSTRUCTIONS.md)**, in Dutch. Change that file to
change how it thinks and writes. They are read at every look back. Extra wishes from the portal are added underneath and never win from
the file.

| File | Job |
| --- | --- |
| `settings.py` | What a person may set, and between which limits |
| `engine.py` | `step(state, settings, candles) -> state`. Pure: the same input gives the same result, also after a restart or a day away |
| `choose.py` | Which rule, with which parameters, on past candles only |
| `changes.py` | The six changes that exist, and the numbers each one needs. Nothing can be added to this list from outside |
| `review.py` | The numbers of a period, and the rules that write and pick when Claude does not |
| `mind.py` | Claude: reads the instructions and the numbers, picks 0 to 2 changes from the list, writes the text. Then the code checks it |
| `report.py` | What the portal and the site show |
| `trial.py`, `demo.py` | The same engine over history, and the twelve runs for the site |
| `live.py` | Every five minutes in the service |

What it cannot do, whatever Claude or a wish says: pass a setting, trade without a stop, go on after the biggest allowed fall (only
a person starts it again), or use a change that is not on the list. An answer with an unknown change, a number that was not in the material,
advice, a promise or a hidden loss is thrown away; the rules then write the review. With `LLM_PROVIDER=fake` the rules always do.

Limits count at the moment a position opens. Prices move afterwards, so what is in the market can grow past the biggest allowed
stake, and a gap in the price can cost more than the planned risk.

### Lab, candles and examples

```
python -m blackdivision.departments.trading.lab                  # fetch, test, print; --post replaces the set in Laravel
python -m blackdivision.departments.trading.lab --fee 0.8        # the same with another fee per side
python -m blackdivision.departments.trading.lab.calibrate        # how often it finds something in pure noise
python -m blackdivision.departments.trading.lab.plays            # examples for the 3D stage on the site
python -m blackdivision.departments.trading.pilot.demo           # the twelve trial runs for the site
```

What came out, and what it does not say: [docs/strategy-lab.md](../docs/strategy-lab.md).

### In the service

With `TRADING_ENABLED=true` the service runs the desk every minute, the Pilot every five minutes (when it is switched on in the portal)
and the lab once a day (`TRADING_LAB_DAILY=false` switches that off). The lab also sends the candle counts. Jobs from the portal, `POST
/v1/trading/jobs`, work with the desk off too: two at a time, each in its own process.
