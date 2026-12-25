# Strategy lab: do these trading rules work? (25 December 2026)

Papier, geen echt geld, geen advies.

**Answer.** No rule shows evidence. All 72 tests end in "Geen bewijs". For 69 of them the honest reason is that there
were too few trades to judge; the other 3 have a margin that includes zero. On 5-minute candles, where there are enough
trades, the rules clearly lose, and the loss is about the size of the costs.

## Method

- **Data.** Kraken's public candles of BTC/EUR and ETH/EUR: 1 hour (30 days), 4 hours (4 months), 1 day (2 years). The
  downloaded 1-minute history extends the hours when it joins without a gap. No account, no key; every call goes
  through the desk's network guard.
- **Rules.** EMA trend, Donchian breakout, momentum, RSI pullback, Bollinger reversion, and the desk's current Entry rule.
  Each one long or flat, and once more with shorts (simulated).
- **No look-ahead.** A signal comes from a closed candle and fills at the next open. Tests change the future and check
  that nothing before it moves.
- **Costs.** 0.25% fee per side and half of a 0.05% spread on every fill: about 0.55% per round trip.
- **Walk-forward.** Pick the parameters with the best Sharpe on 240 candles, trade the next 60 unseen ones, roll on. Only
  unseen candles count. The Entry rule has fixed settings, so nothing is picked there.
- **Evidence.** A block bootstrap (2,000 draws, blocks of consecutive trades) gives a 90% margin for the average trade. The
  correction shares the 5% chance of a false hit over all 540 combinations that were tried in the run.
- **Verdict.** *Geen bewijs*: fewer than 30 unseen trades, or the margin includes zero. *Zwak bewijs*: above zero, but not
  after the correction, or not better than buy and hold for the risk (Sharpe). *Tot nu toe sterk bewijs*: above zero
  after the correction, better than buy and hold, and in both halves the average trade is positive and the Sharpe
  beats buy and hold.

## Does the lab itself work?

Random walks have no edge, so every hit there is false. 400 random walks × 6 rules, half long only and half with shorts:

| Reeks | Tests | Geen | Zwak | Sterk | Met 30+ trades | Daarvan niet 'geen' |
| --- | --- | --- | --- | --- | --- | --- |
| 720 candles, met kosten | 2400 | 100,00% | 0,00% | 0,00% | 208 | 0,00% |
| 720 candles, zonder kosten | 2400 | 99,25% | 0,75% | 0,00% | 368 | 4,89% |
| 3000 candles, met kosten | 2400 | 99,71% | 0,29% | 0,00% | 2239 | 0,31% |
| 3000 candles, zonder kosten | 2400 | 94,96% | 5,00% | 0,04% | 2239 | 5,40% |

- With costs, as in the real run, it never called a random walk of this length evidence.
- Without costs about 5% of the series with 30 or more trades come out as "zwak", which is what a 90% margin should
  do. "Zwak bewijs" can therefore be luck, one time in twenty.
- An edge planted on purpose (waves of 24 candles) is found. The RSI rule looks for something else and rightly finds
  nothing.

Planted waves, 3000 candles, with costs:

| Reeks | Tests | Geen | Zwak | Sterk | Met 30+ trades | Daarvan niet 'geen' |
| --- | --- | --- | --- | --- | --- | --- |
| EMA-trend | 400 | 1,25% | 34,75% | 64,00% | 400 | 98,75% |
| Donchian-uitbraak | 400 | 0,00% | 0,00% | 100,00% | 400 | 100,00% |
| Momentum | 400 | 0,00% | 0,00% | 100,00% | 400 | 100,00% |
| RSI-terugval | 400 | 100,00% | 0,00% | 0,00% | 400 | 0,00% |
| Bollinger-terugkeer | 400 | 0,00% | 0,25% | 99,75% | 400 | 100,00% |
| Entry-regel van de desk | 400 | 48,50% | 7,50% | 44,00% | 206 | 100,00% |

Measure it again: `python -m blackdivision.departments.trading.lab.calibrate --seeds 400` (about 4 minutes).

## Results

Run of 25 December 2026, 01:49 UTC. Unseen periods: 1 hour from 3 December, 4 hours from 6 October, 1 day from
1 September 2025.

- **72 × geen bewijs, 0 × zwak, 0 × sterk.**
- Long only: 4 of 36 tests ended above zero after costs, by at most 1.5%. With simulated shorts: 15 of 36, in a
  market that fell.
- 63 of 72 did better than buy and hold. That says little: prices fell 5% to 62% in these periods, so holding
  cash part of the time was enough. Only 19 of 72 made anything at all.
- These counts move from day to day. A run three hours earlier had 64 and 16; the verdicts were the same.
- The best looking result is the Entry rule on ETH with daily candles and shorts: +36%, margin above zero. It rests on
  **7 trades**. The same rule on BTC has a margin around zero. This is why the 30-trade rule exists.
- Bollinger reversion was the worst: it keeps buying in a fall and has no stop (down to −63%).

| Regel | Markt | Candle | Kant | Trades | Netto | Vasthouden | Diepste daling | Gem. trade (90%-marge) | Oordeel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EMA-trend | BTC/EUR | 1h | long | 8 | 1,5% | -15,7% | 8,1% | 0,20% (-0,83% tot 1,22%) | Geen bewijs |
| EMA-trend | BTC/EUR | 1h | long/short (gesimuleerd) | 13 | 15,8% | -15,7% | 15,0% | 1,29% (-0,91% tot 4,15%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 1h | long | 10 | -7,6% | -15,7% | 11,9% | -0,77% (-1,82% tot 0,32%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 1h | long/short (gesimuleerd) | 19 | -5,5% | -15,7% | 22,9% | -0,25% (-1,20% tot 0,89%) | Geen bewijs |
| Momentum | BTC/EUR | 1h | long | 11 | 0,8% | -15,7% | 12,6% | 0,09% (-0,80% tot 0,98%) | Geen bewijs |
| Momentum | BTC/EUR | 1h | long/short (gesimuleerd) | 26 | 19,5% | -15,7% | 15,8% | 0,81% (-0,57% tot 2,69%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 1h | long | 10 | -6,9% | -15,7% | 7,3% | -0,70% (-1,31% tot -0,18%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 1h | long/short (gesimuleerd) | 22 | -13,4% | -15,7% | 16,0% | -0,63% (-1,05% tot -0,22%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 1h | long | 5 | -23,6% | -15,7% | 30,4% | -4,67% (-11,79% tot 0,37%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 1h | long/short (gesimuleerd) | 9 | -24,1% | -15,7% | 30,4% | -2,66% (-7,62% tot 0,71%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 1h | long | 4 | -3,8% | -15,7% | 8,1% | -0,94% (-2,34% tot 0,46%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 1h | long/short (gesimuleerd) | 8 | -3,2% | -15,7% | 6,1% | -0,38% (-1,57% tot 0,42%) | Geen bewijs |
| EMA-trend | BTC/EUR | 4h | long | 12 | -23,8% | -40,3% | 27,4% | -2,21% (-3,31% tot -1,14%) | Geen bewijs |
| EMA-trend | BTC/EUR | 4h | long/short (gesimuleerd) | 18 | 4,9% | -40,3% | 22,7% | 0,61% (-1,78% tot 4,40%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 4h | long | 11 | -27,5% | -40,3% | 30,9% | -2,86% (-4,09% tot -1,57%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 4h | long/short (gesimuleerd) | 15 | -3,1% | -40,3% | 27,8% | -0,04% (-2,61% tot 2,95%) | Geen bewijs |
| Momentum | BTC/EUR | 4h | long | 19 | -20,5% | -40,3% | 27,1% | -1,17% (-1,96% tot -0,30%) | Geen bewijs |
| Momentum | BTC/EUR | 4h | long/short (gesimuleerd) | 22 | 19,1% | -40,3% | 16,3% | 1,15% (-1,14% tot 4,06%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 4h | long | 1 | -0,9% | -40,3% | 1,1% | -0,92% | Geen bewijs |
| RSI-terugval | BTC/EUR | 4h | long/short (gesimuleerd) | 9 | 4,5% | -40,3% | 5,1% | 0,52% (-0,84% tot 2,07%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 4h | long | 10 | -17,3% | -40,3% | 32,1% | -1,56% (-5,03% tot 1,78%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 4h | long/short (gesimuleerd) | 16 | -12,7% | -40,3% | 28,7% | -0,62% (-2,41% tot 1,00%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 4h | long | 3 | -2,0% | -40,3% | 6,6% | -0,63% (-2,92% tot 1,67%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 4h | long/short (gesimuleerd) | 6 | -5,1% | -40,3% | 10,9% | -0,83% (-2,34% tot 0,35%) | Geen bewijs |
| EMA-trend | BTC/EUR | 1d | long | 11 | -10,1% | -50,8% | 24,9% | -0,71% (-3,98% tot 3,04%) | Geen bewijs |
| EMA-trend | BTC/EUR | 1d | long/short (gesimuleerd) | 12 | -10,1% | -50,8% | 35,1% | -0,18% (-5,29% tot 5,12%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 1d | long | 8 | -9,7% | -50,8% | 15,0% | -1,12% (-3,42% tot 0,94%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 1d | long/short (gesimuleerd) | 13 | 24,1% | -50,8% | 30,2% | 2,46% (-2,22% tot 6,97%) | Geen bewijs |
| Momentum | BTC/EUR | 1d | long | 25 | -29,5% | -50,8% | 38,4% | -1,31% (-2,50% tot 0,06%) | Geen bewijs |
| Momentum | BTC/EUR | 1d | long/short (gesimuleerd) | 37 | -23,8% | -50,8% | 43,3% | -0,53% (-2,09% tot 1,20%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 1d | long | 9 | -2,3% | -50,8% | 9,6% | -0,23% (-1,19% tot 0,77%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 1d | long/short (gesimuleerd) | 12 | -17,6% | -50,8% | 19,5% | -1,55% (-3,23% tot -0,11%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 1d | long | 5 | -63,3% | -50,8% | 68,3% | -17,13% (-24,69% tot -10,01%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 1d | long/short (gesimuleerd) | 15 | -53,0% | -50,8% | 60,9% | -4,10% (-8,45% tot -0,24%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 1d | long | 4 | -3,2% | -50,8% | 12,6% | -0,67% (-4,05% tot 2,70%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 1d | long/short (gesimuleerd) | 9 | 11,3% | -50,8% | 19,7% | 1,40% (-2,54% tot 5,82%) | Geen bewijs |
| EMA-trend | ETH/EUR | 1h | long | 9 | 0,4% | -4,5% | 10,9% | 0,07% (-1,02% tot 1,33%) | Geen bewijs |
| EMA-trend | ETH/EUR | 1h | long/short (gesimuleerd) | 12 | 4,3% | -4,5% | 18,6% | 0,41% (-0,84% tot 1,90%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 1h | long | 10 | -7,3% | -4,5% | 10,8% | -0,72% (-1,87% tot 0,65%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 1h | long/short (gesimuleerd) | 13 | 6,5% | -4,5% | 23,4% | 0,58% (-1,38% tot 2,73%) | Geen bewijs |
| Momentum | ETH/EUR | 1h | long | 15 | -1,7% | -4,5% | 16,3% | -0,08% (-1,14% tot 1,29%) | Geen bewijs |
| Momentum | ETH/EUR | 1h | long/short (gesimuleerd) | 31 | -5,1% | -4,5% | 30,5% | -0,12% (-0,94% tot 0,73%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 1h | long | 10 | -7,1% | -4,5% | 7,8% | -0,73% (-1,35% tot -0,13%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 1h | long/short (gesimuleerd) | 18 | -3,4% | -4,5% | 12,5% | -0,17% (-0,86% tot 0,47%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 1h | long | 11 | -5,6% | -4,5% | 15,2% | -0,47% (-2,02% tot 0,68%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 1h | long/short (gesimuleerd) | 11 | -3,3% | -4,5% | 16,5% | -0,27% (-1,48% tot 0,64%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 1h | long | 5 | -3,8% | -4,5% | 7,3% | -0,74% (-2,65% tot 1,24%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 1h | long/short (gesimuleerd) | 11 | -11,4% | -4,5% | 13,7% | -1,07% (-2,01% tot 0,02%) | Geen bewijs |
| EMA-trend | ETH/EUR | 4h | long | 10 | -27,3% | -40,0% | 32,2% | -3,11% (-4,20% tot -1,71%) | Geen bewijs |
| EMA-trend | ETH/EUR | 4h | long/short (gesimuleerd) | 8 | 4,9% | -40,0% | 23,7% | 1,16% (-3,61% tot 6,76%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 4h | long | 11 | -38,6% | -40,0% | 38,6% | -4,32% (-5,06% tot -3,55%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 4h | long/short (gesimuleerd) | 14 | -15,0% | -40,0% | 30,5% | -0,99% (-2,84% tot 1,04%) | Geen bewijs |
| Momentum | ETH/EUR | 4h | long | 19 | -24,8% | -40,0% | 30,9% | -1,44% (-2,42% tot -0,37%) | Geen bewijs |
| Momentum | ETH/EUR | 4h | long/short (gesimuleerd) | 17 | 20,3% | -40,0% | 18,0% | 1,33% (-0,71% tot 3,54%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 4h | long | 8 | 1,5% | -40,0% | 7,2% | 0,22% (-0,94% tot 1,42%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 4h | long/short (gesimuleerd) | 12 | 14,8% | -40,0% | 5,2% | 1,22% (-0,15% tot 2,64%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 4h | long | 10 | -3,1% | -40,0% | 24,4% | -0,16% (-2,41% tot 1,93%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 4h | long/short (gesimuleerd) | 16 | 3,5% | -40,0% | 24,1% | 0,33% (-0,73% tot 1,30%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 4h | long | 2 | -7,4% | -40,0% | 8,0% | -3,74% (-4,47% tot -3,02%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 4h | long/short (gesimuleerd) | 3 | -2,1% | -40,0% | 8,0% | -0,62% (-3,99% tot 2,74%) | Geen bewijs |
| EMA-trend | ETH/EUR | 1d | long | 7 | -9,5% | -61,5% | 40,5% | -0,43% (-8,84% tot 9,67%) | Geen bewijs |
| EMA-trend | ETH/EUR | 1d | long/short (gesimuleerd) | 15 | -6,2% | -61,5% | 36,5% | 0,27% (-3,82% tot 4,52%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 1d | long | 9 | -42,8% | -61,5% | 45,5% | -5,59% (-10,29% tot -0,46%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 1d | long/short (gesimuleerd) | 15 | -22,0% | -61,5% | 50,5% | -0,76% (-5,21% tot 3,50%) | Geen bewijs |
| Momentum | ETH/EUR | 1d | long | 14 | -4,4% | -61,5% | 27,7% | 0,06% (-3,16% tot 3,80%) | Geen bewijs |
| Momentum | ETH/EUR | 1d | long/short (gesimuleerd) | 32 | 16,7% | -61,5% | 38,3% | 0,92% (-1,71% tot 3,71%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 1d | long | 7 | -0,1% | -61,5% | 7,6% | 0,05% (-1,47% tot 1,42%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 1d | long/short (gesimuleerd) | 12 | -4,7% | -61,5% | 19,2% | -0,30% (-1,99% tot 1,54%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 1d | long | 10 | -56,0% | -61,5% | 65,2% | -6,64% (-13,41% tot 0,74%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 1d | long/short (gesimuleerd) | 15 | -55,0% | -61,5% | 67,1% | -4,45% (-8,04% tot -0,94%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 1d | long | 3 | -18,0% | -61,5% | 18,0% | -6,38% (-6,97% tot -5,79%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 1d | long/short (gesimuleerd) | 7 | 36,2% | -61,5% | 11,9% | 5,02% (2,23% tot 9,26%) | Geen bewijs |

### Extra: 5 minutes, from the downloaded history

The desk's Entry rule runs live on 5-minute candles, so that was tested too (23 November to 22 December, training on 7
days, trading the next 2). Printed only; the portal shows 1h, 4h and 1d. Here 20 of the 24 tests have 30 or more trades.

- **24 × geen bewijs. None ended above zero.** In 22 of 24 the whole margin is below zero.
- The average trade loses 0.53%, and a round trip costs about 0.55%. Before costs the signals end up around zero.
  That matches `docs/trading-rule-study.md`.
- The Entry rule lost 26% to 46% with the whole account in every trade. The desk risks 1% per trade, so its own loss
  is smaller; the sign is the same.

| Regel | Markt | Candle | Kant | Trades | Netto | Vasthouden | Diepste daling | Gem. trade (90%-marge) | Oordeel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EMA-trend | BTC/EUR | 5m | long | 67 | -28,3% | -18,7% | 33,9% | -0,48% (-0,78% tot -0,13%) | Geen bewijs |
| EMA-trend | BTC/EUR | 5m | long/short (gesimuleerd) | 122 | -38,8% | -18,7% | 44,9% | -0,38% (-0,66% tot -0,09%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 5m | long | 66 | -34,6% | -18,7% | 38,1% | -0,63% (-0,92% tot -0,33%) | Geen bewijs |
| Donchian-uitbraak | BTC/EUR | 5m | long/short (gesimuleerd) | 131 | -48,7% | -18,7% | 51,4% | -0,49% (-0,72% tot -0,25%) | Geen bewijs |
| Momentum | BTC/EUR | 5m | long | 232 | -75,2% | -18,7% | 76,5% | -0,60% (-0,69% tot -0,50%) | Geen bewijs |
| Momentum | BTC/EUR | 5m | long/short (gesimuleerd) | 480 | -93,4% | -18,7% | 93,7% | -0,56% (-0,63% tot -0,49%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 5m | long | 16 | -7,5% | -18,7% | 8,0% | -0,48% (-0,68% tot -0,28%) | Geen bewijs |
| RSI-terugval | BTC/EUR | 5m | long/short (gesimuleerd) | 18 | -12,3% | -18,7% | 12,8% | -0,72% (-0,96% tot -0,48%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 5m | long | 60 | -27,5% | -18,7% | 27,7% | -0,52% (-0,82% tot -0,26%) | Geen bewijs |
| Bollinger-terugkeer | BTC/EUR | 5m | long/short (gesimuleerd) | 109 | -43,6% | -18,7% | 45,1% | -0,51% (-0,68% tot -0,37%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 5m | long | 58 | -31,3% | -18,7% | 31,8% | -0,64% (-0,78% tot -0,50%) | Geen bewijs |
| Entry-regel van de desk | BTC/EUR | 5m | long/short (gesimuleerd) | 110 | -46,4% | -18,7% | 46,8% | -0,56% (-0,63% tot -0,49%) | Geen bewijs |
| EMA-trend | ETH/EUR | 5m | long | 66 | -28,0% | -5,2% | 32,9% | -0,48% (-0,82% tot -0,10%) | Geen bewijs |
| EMA-trend | ETH/EUR | 5m | long/short (gesimuleerd) | 128 | -45,0% | -5,2% | 48,0% | -0,45% (-0,67% tot -0,21%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 5m | long | 54 | -13,2% | -5,2% | 21,1% | -0,25% (-0,64% tot 0,17%) | Geen bewijs |
| Donchian-uitbraak | ETH/EUR | 5m | long/short (gesimuleerd) | 116 | -24,6% | -5,2% | 35,3% | -0,23% (-0,48% tot 0,05%) | Geen bewijs |
| Momentum | ETH/EUR | 5m | long | 177 | -62,3% | -5,2% | 64,0% | -0,54% (-0,68% tot -0,38%) | Geen bewijs |
| Momentum | ETH/EUR | 5m | long/short (gesimuleerd) | 325 | -81,4% | -5,2% | 82,2% | -0,51% (-0,62% tot -0,39%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 5m | long | 19 | -12,6% | -5,2% | 12,7% | -0,70% (-0,82% tot -0,58%) | Geen bewijs |
| RSI-terugval | ETH/EUR | 5m | long/short (gesimuleerd) | 22 | -13,3% | -5,2% | 13,9% | -0,65% (-0,73% tot -0,55%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 5m | long | 55 | -37,3% | -5,2% | 37,9% | -0,83% (-1,19% tot -0,51%) | Geen bewijs |
| Bollinger-terugkeer | ETH/EUR | 5m | long/short (gesimuleerd) | 107 | -56,2% | -5,2% | 57,2% | -0,75% (-1,03% tot -0,50%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 5m | long | 54 | -26,0% | -5,2% | 26,6% | -0,55% (-0,65% tot -0,45%) | Geen bewijs |
| Entry-regel van de desk | ETH/EUR | 5m | long/short (gesimuleerd) | 101 | -42,3% | -5,2% | 42,8% | -0,54% (-0,63% tot -0,45%) | Geen bewijs |

## What this means, and what it does not

- There is no reason in this data to trade any of these rules, also not on paper with the hope of a profit.
- "Geen bewijs" is not proof that a rule never works. With 5 to 30 trades only a very large edge would show.
- A positive number in the table is not a prediction. With 72 tests some look good by luck alone.

## Limits

- One exchange, two coins that move together, one period with mostly falling prices. The 72 tests are not 72
  independent looks.
- Kraken gives 720 candles per timeframe. Running daily moves the window; it doesn't make it longer.
- The spread is fixed at 0.05%. No slippage, no failed orders; shorts pay no financing, so they look better than they are.
- Every trade uses the whole account. The Entry rule is tested with its stop and target only, without the desk's early
  exit, break-even move, news rule and position limits.
- The chosen parameters differ per window; the portal shows the latest set. An open position at the end is closed at the
  last price, with costs.
- The rules and their ranges were picked by people who know how markets went. No correction removes that.

## Run it

```
python -m blackdivision.departments.trading.lab             # fetch, run, print (about 15 seconds on 16 cores)
python -m blackdivision.departments.trading.lab --minutes   # and the 5-minute extra
python -m blackdivision.departments.trading.lab --post      # and replace the set in the portal
```

With `TRADING_ENABLED=true` the agents service does this by itself: 3 minutes after a start and every day at 00:20 UTC,
in two separate processes so the desk keeps its minute. `TRADING_LAB_DAILY=false` switches it off.
