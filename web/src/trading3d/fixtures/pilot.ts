import type { Report, Run } from '../pilot/types'

/** Made up, only for tests: ten points, two reviews, one change. */
const report = (end: number, adjust: boolean): Report => ({
  disclaimer: 'Papier, geen echt geld, geen advies.', from: '2026-01-01', to: '2026-01-10',
  settings: { risk_per_trade: 0.005, max_drawdown: 0.08, markets: ['BTC/EUR', 'SPYx/USD'] },
  start: 10000, equity: end, net_return: end / 10000 - 1, benchmark_return: -0.1, benchmark: 'Gelijk verdeeld kopen en vasthouden',
  max_drawdown: 0.03, costs: 30, trades_count: 5, why: 'Maar 5 trades.',
  equity_curve: Array.from({ length: 10 }, (_, i) => [1000 + i * 100, 10000 + ((end - 10000) * i) / 9, 10000 - (1000 * i) / 9]),
  reviews: [
    { id: 'a', ts: 1300, summary: 'Week 1.', numbers: { net: 0, costs: 10, benchmark: 0, trades: 2 }, changes: [] },
    {
      id: 'b', ts: 1600, summary: 'Week 2.', numbers: { net: 0, costs: 12, benchmark: 0, trades: 1 },
      changes: [{
        id: 'c', kind: 'switch_rule', market: 'SPYx/USD', before: { rule: 'ema_trend', params: { fast: 10 } }, after: { rule: 'inside_bar', params: { trend: 50 } },
        reason: 'Die deed het beter.', status: adjust ? 'applied' : 'proposed', effect: adjust ? 'Sindsdien 1 trade, samen -25 euro.' : null,
      }],
    },
  ],
})
export const runs: Run[] = (['voorzichtig', 'gewoon', 'ruim'] as const).flatMap((risk) => (['swing', 'position'] as const).flatMap((style) => [true, false].map((adjust) => ({ risk, style, adjust, report: report(adjust ? 9600 : 9800, adjust) }))))
