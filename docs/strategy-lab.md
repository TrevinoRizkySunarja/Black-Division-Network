# Strategy lab: do these trading rules work? (27 December 2026)

Papier, geen echt geld, geen advies.

**Answer.** No. All 338 tests end in "Geen bewijs", and so do all 124 counts of candle patterns. For 272 of the 338 the
reason is that there were too few trades to judge. Of the 66 with 30 trades or more, 44 have a margin that lies wholly below zero and 22
one that includes zero. Not one is above it. The average trade lost 0.48%, a little less than the 0.55% it costs to buy and sell once.

The self-running agent that trades with these rules (the Pilot) has no edge either; see [below](#the-pilot-on-past-prices).

## Method

- **Data.** Kraken's public candles. BTC/EUR and ETH/EUR: 15 minutes (5 weeks), 1 hour (5 weeks), 4 hours (4 months) and
  1 day (2 years). Five stock tokens in dollars: 1 hour (30 days) and 1 day (about 500 days). They follow Apple, Nvidia,
  Tesla, the S&P 500 and the Nasdaq-100. A token is not a share, and the difference between euro and dollar is left out.
  Downloaded 1-minute history extends the 15 minutes and hours of BTC and ETH when it joins without a gap. No account, no
  key; every call goes through the desk's network guard.
- **Rules.** Fourteen: EMA trend, Donchian breakout, momentum, RSI pullback, Bollinger reversion, the desk's own Entry rule,
  MACD cross, Supertrend, Keltner breakout, opening range, VWAP reversion, inside bar, engulfing candle and Turtle. Opening
  range and VWAP need a day inside the candles, so they run on 15 minutes and 1 hour only. BTC and ETH run long only and
  once more with simulated shorts; the stock tokens long only.
- **No look-ahead.** A signal comes from a closed candle and fills at the next open. Tests change the future and check
  that nothing before it moves.
- **Costs.** 0.25% fee per side and half of a 0.05% spread on every fill: about 0.55% for buying and selling once. **That is
  an assumption, and a friendly one.** Kraken's published fee is up to 0.80% per side for somebody who trades little and
  buys at once. What that does is [below](#with-the-highest-fee).
- **Walk-forward.** Pick the parameters with the best Sharpe on 240 candles, trade the next 60 unseen ones, roll on. Only
  unseen candles count. The Entry rule has fixed settings, so nothing is picked there.
- **Evidence.** A block bootstrap (2,000 draws, blocks of consecutive trades) gives a 90% margin for the average trade. The
  correction shares the 5% chance of a false hit over all 2,470 combinations that were tried in the run.
- **Verdict.** *Geen bewijs*: fewer than 30 unseen trades, or the margin is not above zero. *Zwak bewijs*: above zero, but
  not after the correction, or not better than buy and hold for the risk (Sharpe). *Tot nu toe sterk bewijs*: above zero
  after the correction, better than buy and hold, and in both halves the average trade is positive and the Sharpe
  beats buy and hold.

## Results

Run of 27 December 2026, 17:04 UTC. Unseen periods: 15 minutes from 25 November, 1 hour from 3 December (stock tokens
7 December), 4 hours from 8 October, 1 day from 3 September 2025 (stock tokens 30 April 2026).

**338 x geen bewijs, 0 x zwak, 0 x sterk.** 90 of 338 ended above zero after costs. 145 did better than buy and hold.

| Group | Tests | With 30+ trades | Above zero | Better than holding | Median result | Median of holding | Average trade | Above zero at 0.80% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BTC and ETH, 15m, long only | 28 | 24 | 0 | 2 | -21.3% | -7.2% | -0.47% | 0 |
| BTC and ETH, 15m, with simulated shorts | 28 | 28 | 0 | 1 | -33.8% | -7.2% | -0.52% | 0 |
| BTC and ETH, 1h, long only | 28 | 0 | 6 | 19 | -3.8% | -8.5% | -0.32% | 0 |
| BTC and ETH, 1h, with simulated shorts | 28 | 7 | 8 | 16 | -7.7% | -8.5% | -0.25% | 1 |
| BTC and ETH, 4h, long only | 24 | 0 | 3 | 22 | -16.6% | -33.9% | -1.80% | 2 |
| BTC and ETH, 4h, with simulated shorts | 24 | 3 | 12 | 23 | +0.5% | -33.9% | +0.08% | 7 |
| BTC and ETH, 1d, long only | 24 | 0 | 3 | 23 | -18.6% | -56.4% | -2.09% | 2 |
| BTC and ETH, 1d, with simulated shorts | 24 | 4 | 13 | 24 | +5.8% | -56.4% | +0.42% | 9 |
| Stock tokens, 1h, long only | 70 | 0 | 19 | 2 | -2.9% | +5.1% | -0.30% | 0 |
| Stock tokens, 1d, long only | 60 | 0 | 26 | 13 | -1.4% | +8.6% | -0.64% | 16 |

- **Day trading on 15 minutes: 0 of 56 ended above zero.** This is the only group with plenty of trades, so it is the
  clearest answer in the table. The worst one, the MACD cross on ETH with shorts, lost 77% in 286 trades.
- **Prices of BTC and ETH fell, by 56% (median) on daily candles.** Sitting in cash part of the time was enough to "beat"
  holding there. In the stock tokens, which rose, only 15 of 130 tests did better than holding.
- **The best looking result** is Supertrend on BTC with daily candles and shorts: +76%, from **12 trades** in a market that
  halved, with a margin from -1.07% to 13.61% per trade. Twelve tests have a margin above zero, all with 2 to 15 trades.
  This is why the 30-trade rule exists.

| Rule | Tests | With 30+ trades | Above zero | Better than holding | Median result | Average trade | Above zero at 0.80% |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EMA-trend | 26 | 4 | 12 | 13 | -1.2% | -0.31% | 3 |
| Donchian-uitbraak | 26 | 4 | 8 | 12 | -8.1% | -0.56% | 4 |
| Momentum | 26 | 8 | 7 | 11 | -4.2% | -0.32% | 3 |
| RSI-terugval | 26 | 4 | 5 | 11 | -6.0% | -0.53% | 2 |
| Bollinger-terugkeer | 26 | 4 | 9 | 10 | -5.5% | -0.97% | 5 |
| Entry-regel van de desk | 26 | 2 | 5 | 12 | -3.0% | -0.35% | 3 |
| MACD-kruising | 26 | 10 | 3 | 8 | -16.0% | -0.51% | 0 |
| Supertrend | 26 | 4 | 10 | 13 | -4.3% | -0.35% | 3 |
| Keltner-uitbraak | 26 | 4 | 10 | 13 | -2.7% | -0.48% | 5 |
| Openingsuitbraak | 13 | 3 | 1 | 5 | -3.4% | -0.28% | 0 |
| VWAP-terugkeer | 13 | 4 | 1 | 3 | -8.0% | -0.56% | 0 |
| Inside bar met de trend | 26 | 4 | 9 | 12 | -6.4% | -0.59% | 4 |
| Omhelzing met de trend | 26 | 7 | 4 | 11 | -9.2% | -0.48% | 1 |
| Turtle | 26 | 4 | 6 | 11 | -6.6% | -0.50% | 4 |

The portal has every single test. The command under [Run it](#run-it) prints the whole table.

### With the highest fee

The same prices at 0.80% per side: again 338 x geen bewijs. **37 of 338 above zero instead of 90**, and the average trade loses
1.56% instead of 0.48%. Of the 63 tests with 30 trades or more, 59 have a margin wholly below zero.

### Extra: 5 minutes

The desk's Entry rule runs live on 5-minute candles, so those were tested too, on the downloaded history of BTC and ETH
(23 November to 22 December, training on 7 days, trading the next 2). Printed only, not in the portal. Opening range and
VWAP are not in here.

**48 x geen bewijs. None ended above zero**, 2 did better than holding. In 43 of 48 the whole margin is below zero. The
average trade loses 0.50%, about the costs; before costs the signals end up around zero. That matches
`docs/trading-rule-study.md`. The Entry rule lost 26% to 46% with the whole account in every trade. The desk risks 1% per
trade, so its own loss is smaller; the sign is the same.

## Candle patterns

For 31 patterns of the library the lab counts what happened after them: the move from the next open to the close five
candles later, compared with every other moment. All markets of a timeframe are counted together. The definitions are in
`agents/src/blackdivision/departments/trading/candles.py` and were fixed before looking at any result.

- **124 counts (31 patterns, 4 timeframes): 124 x geen bewijs.**
- 26 of the 31 are said to point up or down. In only 6 of their counts was the pattern seen 30 times or more: hammer, shooting
  star, tweezer bottom and the falling marubozu on 15 minutes, both marubozu on 1 hour. The difference was between -0.16% and
  +0.12%, with zero inside every margin.
- Costs are not taken off here. Even a real difference of 0.12% is far below the 0.55% it costs to buy and sell.
- 26 counts found nothing at all. Dark cloud cover and piercing line need a gap between two candles, and a market that
  never closes hardly has any: they were seen 3 times and twice. Three black crows and the rising and falling three methods were not seen once.
- Doji, long-legged doji, spinning top, inside bar and outside bar are said to mean "undecided". They get a count but never a verdict.
- BTC and ETH move together, so a pattern on both at the same moment is counted twice while it is one event. The margins
  are therefore a bit too narrow.

## The Pilot on past prices

The Pilot chooses a rule, trades with a stop, looks back and adjusts itself. Twelve trial runs over all seven markets, with
the same code as the live one, on 27 December 2026. They looked back every week. "Adjusts" changed its own settings, "proposes" only wrote
down what it would change. The rules wrote these reviews, not Claude.

| Risk | Style and period | Adjusts | Proposes | Holding | Deepest fall | Trades |
| --- | --- | --- | --- | --- | --- | --- |
| voorzichtig | swing, 8 Oct to 27 Dec 2026 | -0.67% | -0.42% | -16.67% | 1.20% | 13 / 12 |
| gewoon | swing, same | -1.84% | -0.85% | -16.67% | 2.45% | 14 / 12 |
| ruim | swing, same | -3.67% | -1.71% | -16.67% | 4.86% | 14 / 12 |
| voorzichtig | position, 30 Apr to 27 Dec 2026 | +0.91% | +0.88% | -6.95% | 1.38% | 33 / 35 |
| gewoon | position, same | +1.12% | +1.21% | -6.95% | 2.66% | 39 / 42 |
| ruim | position, same | +2.17% | +2.38% | -6.95% | 6.70% | 44 / 47 |

- **All twelve: geen bewijs.** Every margin includes zero. The six that ended above zero prove nothing.
- **Adjusting itself did not help.** It did worse than only proposing in 5 of the 6 pairs. With one or three changes per run that says
  little, but it is no reason to call it an improvement.
- It lost less than holding because most of the money stayed out of a falling market. That is what the limits do, not the rules.
- Three runs on BTC and ETH only, outside the twelve, all lost: day trading with "ruim" lost 4.71% in a month and paid 10.7% of
  the budget in costs (37 trades). With "gewoon", position trading from September 2025 lost 2.79% with 14 trades, and swing
  trading since 8 October 2.68% with 8.
- The twelve are the ones on the site, all of them, also the losing ones. They overlap in time and share their markets: this is
  not twelve times evidence.

## Does the lab itself work?

Random walks have no edge, so every hit there is false. 100 random walks x 14 rules, half long only and half with shorts:

| Reeks | Tests | Geen | Zwak | Sterk | Met 30+ trades | Daarvan niet 'geen' |
| --- | --- | --- | --- | --- | --- | --- |
| 720 candles, met kosten | 1400 | 100,00% | 0,00% | 0,00% | 146 | 0,00% |
| 720 candles, zonder kosten | 1400 | 99,43% | 0,57% | 0,00% | 212 | 3,77% |
| 3000 candles, met kosten | 1400 | 99,79% | 0,21% | 0,00% | 1357 | 0,22% |
| 3000 candles, zonder kosten | 1400 | 94,50% | 5,50% | 0,00% | 1357 | 5,67% |

- With costs, as in the real run, it called a random walk "zwak" in 3 of 2,800 tests and never "sterk".
- Without costs about 5% of the series with 30 or more trades come out as "zwak", which is what a 90% margin should
  do. "Zwak bewijs" can therefore be luck, one time in twenty.

An edge planted on purpose (waves of 24 candles, 3000 candles, with costs, 100 series per rule) is found:

| Regel | Geen | Zwak | Sterk |
| --- | --- | --- | --- |
| Donchian, Momentum, Bollinger, MACD, Supertrend, Keltner, Openingsuitbraak, Turtle | 0% | 0% | 100% |
| Omhelzing met de trend | 0% | 39% | 61% |
| EMA-trend | 0% | 43% | 57% |
| Entry-regel van de desk | 48% | 16% | 36% |
| Inside bar met de trend | 6% | 80% | 14% |
| RSI-terugval, VWAP-terugkeer | 100% | 0% | 0% |

The last two look for something else than these waves and rightly find nothing.

## What this means, and what it does not

- There is no reason in this data to trade any of these rules, also not on paper with the hope of a profit.
- "Geen bewijs" is not proof that a rule never works. With 5 to 30 trades only a very large edge would show.
- A positive number in a table is not a prediction. With 338 tests some look good by luck alone.
- These counts move from day to day, because the window moves.

## Limits

- One exchange, seven markets, one period. BTC and ETH move together, and so do the five stock tokens. The 338 tests are not
  338 independent looks.
- Kraken gives 720 candles per timeframe. Running daily moves the window; it doesn't make it longer. The stock tokens have
  existed for about 500 days.
- A stock token trades day and night on Kraken, also when the stock exchange is closed. Its price can then differ from the share.
- The spread is fixed at 0.05%, also for the stock tokens, where the real one is probably wider. No slippage, no failed orders;
  shorts pay no financing, so they look better than they are.
- Every test puts the whole account in each trade. The Entry rule is tested with its stop and target only, without the desk's early
  exit, break-even move, news rule and position limits.
- The chosen parameters differ per window; the portal shows the latest set. An open position at the end is closed at the
  last price, with costs.
- The rules and their ranges were picked by people who know how markets went. No correction removes that.
- **The 3D examples on the site are examples, not results.** There is one winner and one loser for each of 13 rules (the
  desk's Entry rule is left out). Each is the middle one of the winners or losers that fit in a view of 70 candles, so
  trades that ran longer are not shown. Half of the examples win; in the tests 29% of
  the trades did.

## Run it

```
python -m blackdivision.departments.trading.lab                  # fetch, run, print
python -m blackdivision.departments.trading.lab --fee 0.8        # the same with another fee per side, in percent
python -m blackdivision.departments.trading.lab --minutes        # and the 5-minute extra
python -m blackdivision.departments.trading.lab --post           # and replace the set in the portal
python -m blackdivision.departments.trading.lab.calibrate --seeds 100 --workers 4     # does the lab itself work (3 minutes)
python -m blackdivision.departments.trading.pilot trial --style swing --risk gewoon   # the Pilot over past prices
python -m blackdivision.departments.trading.pilot.demo           # the twelve runs above (1 minute)
```

The whole set took 32 seconds with two processes on a PC with 16 cores: 21 to fetch, 11 to test.

With `TRADING_ENABLED=true` the agents service does this by itself: 3 minutes after a start and every day at 00:20 UTC,
in two separate processes so the desk keeps its minute. `TRADING_LAB_DAILY=false` switches it off.
