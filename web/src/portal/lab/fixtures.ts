/** Lab results in the exact shapes of the contract (docs: nine-worlds design, "Strategy lab"). Made up for tests. */
import type { Candle, Lab, LabResult, LabRow, LabTrade } from '../types'

export const DAY = 86_400
const START = Date.UTC(2026, 1, 25) / 1000

export const row = (extra: Partial<LabRow> = {}): LabRow => ({
  id: 'ema_trend:BTC-EUR:1d:long', strategy: 'ema_trend', name: 'EMA-trend', rule: 'Koop als het snelle gemiddelde boven het langzame komt, verkoop als het eronder zakt.',
  pair: 'BTC/EUR', timeframe: '1d', side: 'long', from: '2025-06-01T00:00:00Z', to: '2026-12-23T00:00:00Z', params: { fast: 20, slow: 50 }, combinations: 24,
  net_return: 0.031, benchmark_return: 0.12, max_drawdown: 0.08, benchmark_drawdown: 0.3, trades: 41, win_rate: 0.39, profit_factor: 1.1, sharpe: 0.4,
  mean_trade: 0.0011, interval: [-0.004, 0.006], verdict: 'none', why: 'De marge loopt van onder tot boven nul.', ...extra,
})

export const lab: Lab = {
  made_at: '2026-12-24T05:10:00Z', disclaimer: 'Papier, geen echt geld, geen advies',
  results: [
    row(),
    row({ id: 'donchian:ETH-EUR:4h:long', strategy: 'donchian', name: 'Donchian-uitbraak', pair: 'ETH/EUR', timeframe: '4h', trades: 64, net_return: 0.094, mean_trade: 0.0042, interval: [0.0004, 0.008], verdict: 'weak', why: 'Boven nul, maar niet na de correctie voor 18 combinaties.' }),
    row({ id: 'momentum:BTC-EUR:4h:long', strategy: 'momentum', name: 'Momentum', timeframe: '4h', trades: 88, net_return: 0.2, mean_trade: 0.006, interval: [0.002, 0.01], verdict: 'strong_so_far', why: 'Boven nul na de correctie, in beide helften van de test.' }),
    row({ id: 'rsi:ETH-EUR:1h:long_short', strategy: 'rsi', name: 'RSI-dip', pair: 'ETH/EUR', timeframe: '1h', side: 'long_short', trades: 0, win_rate: 0, profit_factor: null, sharpe: 0, mean_trade: null, interval: null, net_return: 0, why: 'Geen trades in de test.' }),
  ],
}

/** A slow wave with noise that is the same every time, so pictures and tests repeat. */
export const candles: Candle[] = Array.from({ length: 300 }, (_, i) => {
  const at = (n: number) => 72_000 + Math.sin(n / 24) * 9_000 + Math.sin(n / 7) * 2_400 + Math.sin(n * 12.9898) * 700 + n * 22
  const [open, close] = [at(i), at(i + 1)]
  const wick = 300 + Math.abs(Math.sin(i * 7.7)) * 900
  return [START + i * DAY, open, Math.max(open, close) + wick, Math.min(open, close) - wick, close]
})

const trade = (from: number, to: number, side: LabTrade['side'] = 'long'): LabTrade => {
  const [inn, out] = [candles[from][1], candles[to][1]]
  return { side, in_ts: candles[from][0], in_price: inn, out_ts: candles[to][0], out_price: out, net: (side === 'long' ? out / inn - 1 : inn / out - 1) - 0.006 }
}

export const result: LabResult = {
  ...row({ side: 'long_short' }), candles,
  trades_list: [trade(12, 40), trade(58, 95, 'short'), trade(120, 141), trade(170, 188), trade(214, 236, 'short'), trade(262, 290)],
  equity: Array.from({ length: 200 }, (_, i) => [START + i * 1.5 * DAY, 1 + Math.sin(i / 30) * 0.05 + i * 0.0001, 1 + Math.sin(i / 16) * 0.12 + i * 0.0006]),
}
result.equity[0] = [START, 1, 1]
