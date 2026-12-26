# Trading in depth: design (26 December 2026)

Asked by Trevino: strategies, a candle library, how to trade, rug pulls, brokers, videos, prices and courses explained, how AI
helps, an automatic agent that only needs its settings and improves itself, an ad for it, more functions, assignments and
services, day trading / stocks / crypto, and interactive 3D candle strategies in which bots tick off conditions and point at
the chart with arrows.

His answers: **learning material and agent are internal (portal)**; the one public offer is **"Strategie laten testen"**; the
agent trades **fake money now, a broker test account later**; the ad is **on the site and a short video**; "coursen" means
**prices and courses**.

## Hard limits (unchanged)
- Paper only. No live orders, no exchange or broker account, no keys, no money of anyone. The only network door of the desk
  stays `netguard.py` (GET, Kraken public data, the RSS feeds).
- No advice, no signals, no prediction, no "this will earn". A result is always shown with costs, period, number of trades
  and uncertainty, and with "Papier, geen echt geld, geen advies". A paper profit is never a selling point.
- "Strategie laten testen" is **in voorbereiding**: visible, not bookable, until a lawyer or the AFM confirms that it is
  allowed. No price, no order button. The customer brings the rule, we test it, we never say "buy" or "use this".
- No affiliate links, no referral codes, no ranking of brokers ("beste broker"). Facts with a source and a check date.
- Never copy text, names, logos or course material of others. Videos are links to the original on YouTube, by title and
  channel; nothing loads from YouTube until someone clicks, then `youtube-nocookie.com`.
- Dutch texts: short, plain, no hype (see `design-system/black-division/MASTER.md` and existing copy). No em dashes.

## Approaches
1. Pilot on the existing desk ledger. Rejected: that ledger is per minute, two euro pairs, six fixed agents.
2. **Chosen: one pure pilot engine in Python**, `step(state, settings, candles) -> state`, used by both the live paper run and
   the trial run on history. Laravel stores settings, state and reports, checks them, and decides who may do what.
3. A language model that decides trades. Rejected: not testable, not repeatable, and it would sell a feeling as a method.

## Markets
`crypto`: BTC/EUR, ETH/EUR. `stocks`: AAPLx/USD, NVDAx/USD, TSLAx/USD, SPYx/USD, QQQx/USD. The last five are **tokens that
follow a share or index fund** on Kraken (`asset_class=tokenized_asset`), daily since August 2025, thin volume outside US
hours. Say so wherever they appear ("aandelen-token, geen aandeel"). Euro/dollar changes are left out of every sum; say so.
Timeframes: `15m` and `1h` (daytrading; stocks only `1h`), `4h` (swing), `1d` (position). The six-agent Desk stays as it is.

## Files and owners (nobody edits another's files)
| Part | Owner | Files |
| --- | --- | --- |
| Engine | A | `agents/**` , `docs/strategy-lab.md`, exports `web/src/trading3d/data/*.json` |
| API | B | `api/**` except `api/resources/trading/**`, `docs/api-contract.md` |
| Content | C | `api/resources/trading/*.json`, `docs/trading-sources.md` |
| Portal | D | `web/src/portal/**` |
| 3D stage, site, ad | E | `web/src/trading3d/**` (not `data/`), `web/src/worlds/**`, `web/src/site/**`, `web/tools/**` |
Shared rule: at most 4 processes per test run, no `git` writes (the lead commits), no `npm install` / `composer require`.

## 1. Strategy library (A, C, D)
Existing keys stay: `ema_trend donchian momentum rsi_pullback bollinger desk_entry`. New, tested: `macd` (MACD crosses its signal),
`supertrend` (ATR channel), `keltner` (breakout), `opening_range` (first hour of the UTC day for crypto, of the US session
for stocks; only 15m/1h), `vwap_reversion` (only 15m/1h, per day), `inside_bar` (breakout of an inside bar with the trend),
`engulfing_trend` (engulfing candle with the trend), `turtle` (Donchian with ATR stop). Each: pure plan, small grid (max 9),
tests against look-ahead like the existing ones.
Explained only, not tested, with the reason: `dca`, `buy_hold` (benchmark), `grid`, `martingale` (warn), `copy_trading`,
`arbitrage`, `news`, `scalping`.
The daily lab gets the new rules and the stock tokens (1h, 1d; long only for stock tokens). At most 400 results.
Keep one full lab run under about 10 minutes on 2 workers; measure it. The correction counts every combination.

## 2. Candle library (A, C, D)
`api/resources/trading/candles.json`: at least 28 patterns, each with an example of real-looking OHLC rows. A: `trading/candles.py`,
`detect(candles) -> dict[key, list[int]]` (index of the last candle of each hit, no look-ahead), fixed and documented
thresholds, and a test that every example in the JSON is recognised as its own key. Then `candle_stats(series)`: per pattern and
timeframe how often it occurred, the mean move over the next 5 candles in the direction the textbook claims, the same for
all candles (baseline), a 90% block-bootstrap margin of the difference, and a verdict `none|weak|strong_so_far` with the
correction for the number of patterns. It goes to Laravel with the daily lab.

## 3. The Pilot: the automatic agent (A, B, D)
Settings = `{"budget":10000 (1000..100000), "markets":["BTC/EUR",...] (1..7), "style":"day|swing|position", "strategies":[keys] (1..14),
"shorts":bool (crypto only, simulated), "risk_per_trade":0.0025..0.01, "max_exposure":0.1..1.0, "max_positions":1..6,
"daily_loss":0.01..0.05, "max_drawdown":0.05..0.30, "evidence":"explore|strict", "adjust":"auto|ask", "review_every":"day|week"}`
Style gives the timeframe: day 15m (stocks 1h), swing 4h (stocks 1d), position 1d.
How it works, per closed candle:
1. **Kijken**: new closed candles only. **Kiezen**: per market the strategy and parameters with the best training Sharpe after costs
   (the lab's `choose`). `strict`: only a rule with lab verdict weak or better may trade, so it will usually hold cash and
   says so. `explore`: may trade without evidence, that is what the fake money is for.
2. **Handelen**: fill on the next open, 0.25% fee and half the spread, a stop always (2x ATR if the rule has none), size by
   risk per trade, capped by exposure. Daily loss → no new positions until the next Amsterdam day. Drawdown limit → closes
   everything and stops until a person restarts it.
3. **Terugkijken** (review, per day or week): result, costs, against holding, per market and rule, best and worst trade, what the
   previous adjustment did.
4. **Bijsturen**: at most 2 changes per review, from a fixed list: `switch_rule` (a challenger replaces the current rule only if it did
   better on unseen candles too), `lower_risk` (halve after half of the allowed drawdown), `raise_risk` (one step back, never above the
   setting, only after a review without loss), `pause_market` / `resume_market` (after 30+ trades with the margin below zero),
   `fewer_trades` (costs above half of the gross moves → one timeframe slower where data exists). Every change has the reason
   with its numbers, `before`, `after`, and later `effect`. It can never pass a setting. `adjust: ask` → status `proposed`
   until a person accepts or rejects. "Niets veranderen" is a valid outcome and is written down too.
State is JSON and deterministic: same state + settings + candles → same result, also after a restart or a missed day.
Live: every 5 minutes in the agents service, only when `TRADING_ENABLED` and the pilot is on. **Proefrit** (trial): the same
engine over history (all unseen candles), as a job.

```jsonc
// Report (both live and trial; made by A, stored by B, shown by D and E)
{"disclaimer","from","to","currency":"EUR","settings":Settings,"start":10000,"equity":10123.4,"cash":...,"net_return":0.012,
 "benchmark_return":-0.05,"benchmark":"Gelijk verdeeld kopen en vasthouden","max_drawdown":0.03,"costs":81.2,"trades_count":34,
 "win_rate":0.41|null,"mean_trade":0.0004|null,"interval":[lo,hi]|null,"verdict":"none|weak|strong_so_far","why":"Dutch sentence",
 "status":"trading|waiting|day_stop|stopped","now":"one Dutch sentence: what it is doing and why",
 "risk":{"per_trade":0.005,"setting":0.01,"exposure":0.2,"day_loss":0.001,"drawdown":0.02},
 "markets":[{"market","timeframe","rule","rule_name","params":{},"state":"active|paused|cash","why","price","trades","net"}],
 "positions":[{"market","side","rule","opened_ts","entry","stop","target"|null,"size","value","pnl"}],
 "trades":[{"market","side","rule","in_ts","in_price","out_ts","out_price","size","costs","pnl","net","reason"}],   // last 200
 "equity_curve":[[ts,pilot,benchmark]],            // at most 400, in euro
 "reviews":[{"id","ts","summary","good":[str],"bad":[str],"numbers":{"net","costs","benchmark","trades"},
   "changes":[{"id","kind","market"|null,"before","after","reason","status":"applied|proposed|accepted|rejected","effect":str|null}]}],  // last 60
 "log":[{"ts","market"|null,"kind":"look|skip|open|close|stop|review|change|halt","text"}]}                          // last 200
```
```
Service (X-Service-Token), agents → Laravel
GET  /api/service/trading/pilot          {"running":bool,"revision":int,"settings":Settings,"state":obj|null,"decisions":[{"change_id","accept":bool}]}
PUT  /api/service/trading/pilot          {"revision","state","report"}  → 200 {"revision"}; 409 when the revision moved (settings changed, reset): the
                                          engine drops its work and reads again. state ≤ 2 MB.
PUT  /api/service/trading/jobs/{uuid}    {"status":"running|done|failed","progress"?:0..1,"result"?:obj,"error"?}   (done is final; a repeat is 200)
PUT  /api/service/trading/candle-stats   {"made_at","results":[{"pattern","timeframe","count","mean_move","baseline","difference","interval","verdict","why"}]}
Laravel → agents: POST /v1/trading/jobs  {"job_id":uuid,"kind":"trial|test","input":{...}} → 202; 429 when 2 jobs already run
   trial input = Settings.   test input = {"strategy","market","timeframe","side","params"|null}; result = lab Result plus "report_text" (Dutch markdown)
Owner (view on trading):  GET /api/trading/pilot {"running","settings","revision","report"|null,"updated_at","limits":{...ranges},"disclaimer"}
                          GET /api/trading/jobs?kind=  GET /api/trading/jobs/{uuid}   GET /api/trading/candle-stats
                          GET /api/trading/library/{name}  name ∈ basics candles strategies prices rugpulls brokers courses videos ai services assignments
                                → the JSON file of C as it is, plus nothing. 404 otherwise.
   (edit on trading):     POST /api/trading/jobs {"kind","title"≤160,"input"} (20 per hour)
                          PUT /api/trading/assignments/{key} {"done":bool} (own progress; GET /api/trading/assignments gives {"done":[keys]})
   (lead on trading):     PUT /api/trading/pilot {"settings"}   POST /api/trading/pilot/start|stop|reset
                          POST /api/trading/pilot/changes/{id} {"accept":bool}
Job = {"uuid","kind","title","input","status":"queued|running|done|failed","progress","result"|null,"error"|null,"by","created_at","finished_at"}
```
A new setting keeps the money and history; it starts with a review line "instellingen veranderd". Reset asks for confirmation, writes the
old report to a finished job "Afgesloten ronde" first, so nothing is lost.

## 4. Learning (C writes, D shows). `api/resources/trading/<name>.json`, all Dutch, all with `"checked_at"`
```jsonc
basics     {"lessons":[{"key","title","group":"start|daytrading|stocks|crypto|risk|mind|tax","minutes","body":[Block]}]}
Block = {"p":str}|{"h":str}|{"list":[str]}|{"example":{"title","rows":[[label,value]]}}|{"warn":str}|{"tool":"size|costs|rr|loss_recovery"}|{"candle":key}|{"play":strategy key}
candles    {"patterns":[{"key","name","english","group":"one|two|three|more","claims":"up|down|undecided","needs_trend":"up|down|none","rows":[[o,h,l,c]],
             "mark":[first,last],"look":str,"story":str,"claim":str,"trap":str}]}
strategies {"items":[{"key","name","kind":"trend|breakout|reversion|pattern|passive|other","styles":["day","swing","position"],"markets":["crypto","stocks"],"tested":bool,
             "idea","rules":{"in":[str],"out":[str],"stop":str},"fits":str,"fails":str,"costs":str,"warning":str|null}]}
prices     {"topics":[{"key","title","body":[Block]}],"symbols":[{"symbol","name","means"}]}
rugpulls   {"types":[{"key","name","how","signs":[str]}],"checks":[{"key","question","why","where","weight":1..3,"bad":"yes|no"}],
             "cases":[{"name","year","what","lesson","source":{"title","url"}}],"after":[str]}
brokers    {"note","items":[{"key","name","type":"broker|crypto|cfd","country","supervision","register_url","products":[str],"costs":str,"demo":str|null,"api_test":str|null,"watch":str,
             "sources":[{"title","url"}],"checked_at"}],"choose":[str],"fake":[str]}
courses    {"items":[{"key","name","provider","stands_for":str,"level","learn":[str],"cost":str,"time":str|null,"credential":str|null,"for":str,"url","checked_at"}],"fake":[str]}
videos     {"items":[{"id":youtube id,"title","channel","topic":"basics|candles|risk|scams|strategies|stocks|crypto","language","why","watch_for"}]}
ai         {"helps":[{"title","without","with"}],"cannot":[str],"service":[{"step","ai","human"}]}
services   {"items":[{"key","name","for","get":[str],"needs":[str],"never":[str],"status":"internal|preparing|possible","legal":str}]}
assignments{"items":[{"key","title","level":1..3,"topic","task","kind":"choice|number|open","question","options"?,"answer"?,"tolerance"?,"explain","links":[..]}]}
```
Amounts: at least 22 lessons, 28 candles, 22 strategies, 8 broker entries, 8 courses, 12 videos, 8 services, 20 assignments. Every fact that can
change (cost, supervision, rule, tax) has a source opened that day, listed in `docs/trading-sources.md`; not verified → left out.

## 5. Portal (D)
New tabs in the Trading section between Lab and Bord: **Pilot** (state in one sentence, equity against holding, positions, reviews with their
changes, log; settings form with three starting points Voorzichtig / Gewoon / Ruim that only set risk; proefrit; accept/reject), **Tests** (the
"strategie laten testen" workbench: form → job → report to read, print and copy) and **Leren** (own sub navigation for the eleven libraries,
progress of assignments, calculators, rug pull checker, videos on click). The lab list gets filters for rule, market and
timeframe. The candle page shows each pattern drawn from its rows, with our measured numbers next to what the book claims.
The 3D stage of E is loaded lazily in Leren → Strategieën. Phone 390 px, keyboard, reduced motion, light and dark.

## 6. 3D stage with bots (E), public and portal
`web/src/trading3d/`: `<CandleStage play={key} onPlay autoplay? compact? />`, lazy, three.js. Glass-and-light candles in the world's own style
stand in a row; small scout drones (the team: tracker, predictor, commander, maker, reflector) fly to the candles, **tick off**
each condition of the strategy on a checklist, and **point with 3D arrows** at the place in the chart; then entry, stop and target
appear as planes, and the rest of the candles play out. Interactive: choose the strategy, drag to turn, step forward and back, hover or
tap a candle for its four prices, and "Doe het zelf": the visitor taps where the rule fires, the bots check it. Checklist, step text
and outcome are real HTML (readable without WebGL, by keyboard and screen reader). Reduced motion or no WebGL → a drawn
2D chart with the same steps. Budget: 1440x900 p95 ≤ 12 ms; own chunk; nothing loads before it is near the screen.
Data from A: `web/src/trading3d/data/plays.json`, from **real past prices**, with the date and **both a play that worked and one that failed** per strategy:
```jsonc
{"made_at","plays":[{"key":"ema_trend","name","market","timeframe","outcome":"win|loss","candles":[[ts,o,h,l,c]] (45..70),"lines":[{"name","values":[num|null]}],
  "signal":i,"entry":{"i","price"},"stop":num|null,"target":num|null,"exit":{"i","price","reason"},"net":-0.012,
  "checks":[{"text":Dutch,"from":i,"to":i,"price":num,"ok":true,"bot":"tracker|predictor|commander|maker|reflector"}]}]}
```
At least the eight rules ema_trend donchian rsi_pullback bollinger macd inside_bar engulfing_trend opening_range, two plays each.
`web/src/trading3d/data/pilot-demo.json`: from A, 12 trial Reports (risk Voorzichtig/Gewoon/Ruim × style swing/position × adjust auto on/off), trimmed to
≤ 300 kB together, for the ad on the site.

## 7. Site: /diensten/trading (E)
Order: hero (as is) → **the 3D stage** → **the Pilot ad** ("Stel hem één keer in. Hij kijkt, oefent en stelt bij."): the visitor turns risk, style and
self-correction, and sees that run of the pilot on past prices replay: curve against holding, the reviews and the changes it made, with
the loss when there is one → how we test (existing steps) → "Strategie laten testen": what you would get, status **In voorbereiding** →
what it never does. Call to action for a visitor: "Wil je zo'n agent voor je eigen werk? Bekijk software en data" (links to those
services), and contact. No sign-up for trading.

## 8. Video ad (lead, after E)
20 to 25 s, 1080x1920 and 1920x1080, captured frame by frame from the 3D stage with the site's type, Dutch captions, closing line
"Night Operations." and "Oefenagent. Papier, geen echt geld, geen advies." No result figures.

## Later (not now)
Test account at a broker: Trevino makes the account himself; keys only in a gitignored `.env`; only test endpoints on the network
guard's list; an order needs the pilot on **and** a separate switch. Needs its own design.

## 9. The agent itself, in the repository (A, B, D). Asked for explicitly
Package `agents/src/blackdivision/departments/trading/pilot/`: `settings.py` (validated settings and limits), `engine.py` (`step`, pure),
`choose.py`, `review.py`, `changes.py`, `mind.py` (the only part that talks to Claude), `report.py`, `live.py` (loop), `trial.py`,
`__main__.py`, and **`INSTRUCTIONS.md`**: the instructions to the agent, in Dutch, which the code really loads (package data).
- `INSTRUCTIONS.md` holds: who you are, your goal (learn honestly whether a rule works, protect the fake money, never flatter), what you
  see, the loop kijken → kiezen → handelen → terugkijken → bijsturen, how to weigh evidence, when to do nothing, the list of changes
  and their conditions, what you never do, how you write (short Dutch, numbers first, admit loss), and the output format.
- Two layers. **The rules layer** (Python) does every sum, stop and size and computes which changes are *allowed* now, with numbers.
  **The thinking layer** (`mind.py`) gives Claude the instructions plus the review numbers and that list, and Claude picks 0 to 2 changes **from the
  list** and writes the summary, good and bad points. Code checks the answer: unknown change id, a number that is not in the input, advice or
  a promise → the answer is thrown away and the rule-based choice and text are used. So the model can never trade, size, pass a
  limit or invent a figure. Text from outside (news, names) never goes into the prompt.
- Uses the existing provider layer (`core`), with structured output. Without a key (provider `fake`), in trials and in tests the
  rule-based choice is used. The review says who chose: `"by":"rules"|"claude"` (extra field in each review).
- The person can add own instructions: register agent `trading.pilot` ("Pilot") with its `workflow` text, editable where agents are edited
  today. The service GET carries it as `"instructions":str|null`; it is added under the fixed instructions, marked as wishes of
  the owner that never overrule the rules. `GET /api/trading/pilot` gives `"instructions"` too, and the Pilot tab shows them with a link to edit.
  The switch of `trading.pilot` in the register off = the pilot does nothing.
- By hand: `python -m blackdivision.departments.trading.pilot trial --style swing --markets BTC/EUR ETH/EUR --risk 0.005 [--json out.json]` and
  `... pilot instructions` (prints what the agent is told). `agents/README.md` explains this in plain steps.
