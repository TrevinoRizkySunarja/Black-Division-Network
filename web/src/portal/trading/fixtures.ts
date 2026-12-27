/** The Pilot and its jobs in the exact shapes of the contract (docs/api-contract.md, "The Pilot"). Made up for tests. */
import { DAY, result as labResult } from '../lab/fixtures'
import type { CandleStats, Pilot, PilotReport, Settings, TestJob, TrialJob } from './types'

export const settings: Settings = {
  budget: 10_000, markets: ['BTC/EUR', 'ETH/EUR', 'NVDAx/USD'], style: 'swing', strategies: ['ema_trend', 'donchian', 'supertrend'], shorts: false,
  risk_per_trade: 0.005, max_exposure: 0.5, max_positions: 3, daily_loss: 0.02, max_drawdown: 0.15, evidence: 'explore', adjust: 'ask', review_every: 'day',
}
const T = Date.UTC(2026, 11, 24, 12) / 1000

export const report: PilotReport = {
  disclaimer: 'Papier, geen echt geld, geen advies', from: '2026-11-01', to: '2026-12-24', currency: 'EUR', settings, start: 10_000, equity: 9_871.4, cash: 8_612.1,
  net_return: -0.01286, benchmark_return: -0.047, benchmark: 'Gelijk verdeeld kopen en vasthouden', max_drawdown: 0.031, costs: 81.2, trades_count: 34,
  win_rate: 0.41, mean_trade: -0.0004, interval: [-0.004, 0.003], verdict: 'none', why: 'De marge loopt van onder tot boven nul.',
  status: 'trading', now: 'De Pilot houdt Bitcoin vast omdat het snelle gemiddelde boven het trage staat, en wacht bij Ether op een uitbraak.',
  risk: { per_trade: 0.0025, setting: 0.005, exposure: 0.12, day_loss: 0.001, drawdown: 0.022 },
  markets: [
    { market: 'BTC/EUR', timeframe: '4h', rule: 'ema_trend', rule_name: 'EMA-trend', params: { fast: 10, slow: 50 }, state: 'active', why: 'Beste regel in de oefenperiode, na kosten.', price: 74_120.5, trades: 14, net: -0.004 },
    { market: 'ETH/EUR', timeframe: '4h', rule: 'donchian', rule_name: 'Donchian-uitbraak', params: { entry: 20, exit: 10 }, state: 'cash', why: 'Geen uitbraak.', price: 2_480.2, trades: 12, net: 0.002 },
    { market: 'NVDAx/USD', timeframe: '1d', rule: 'supertrend', rule_name: 'Supertrend', params: { period: 10, width: 3 }, state: 'paused', why: '31 trades met een marge onder nul.', price: 181.4, trades: 8, net: -0.011 },
  ],
  positions: [{ market: 'BTC/EUR', side: 'long', rule: 'ema_trend', opened_ts: T - 2 * DAY, entry: 73_400, stop: 71_900, target: null, size: 0.017, value: 1_259.3, pnl: 12.1 }],
  trades: Array.from({ length: 24 }, (_, i) => ({
    market: i % 3 ? 'BTC/EUR' : 'NVDAx/USD', side: 'long' as const, rule: 'ema_trend', in_ts: T - (i + 2) * DAY, in_price: 73_000, out_ts: T - (i + 1) * DAY, out_price: 73_300,
    size: 0.01, costs: 3.6, pnl: i % 2 ? 4.2 : -9.8, net: i % 2 ? 0.006 : -0.013, reason: i % 2 ? 'Het snelle gemiddelde zakte onder het trage.' : 'Stop geraakt.',
  })),
  equity_curve: Array.from({ length: 120 }, (_, i) => [T - (120 - i) * 14_400, 10_000 + Math.sin(i / 9) * 90 - i, 10_000 + Math.sin(i / 14) * 300 - i * 4]),
  reviews: [
    {
      id: 'r2', ts: T, by: 'claude', summary: 'Een rustige dag met een klein verlies. De kosten waren groter dan de winst van de goede trades.',
      good: ['De stop op Ether hield het verlies klein.'], bad: ['Drie trades op Nvidia kostten samen meer dan ze opbrachten.'],
      numbers: { net: -0.0031, costs: 9.4, benchmark: -0.008, trades: 5 },
      changes: [
        { id: 'c3', kind: 'pause_market', market: 'NVDAx/USD', before: 'active', after: 'paused', reason: 'Na 31 trades ligt de hele marge onder nul.', status: 'proposed', effect: null },
        { id: 'c2', kind: 'lower_risk', market: null, before: 0.005, after: 0.0025, reason: 'De helft van het toegestane dal is bereikt.', status: 'applied', effect: null },
      ],
    },
    {
      id: 'r1', ts: T - DAY, by: 'rules', summary: 'Er is niets veranderd: er waren te weinig trades om iets te leren.', good: [], bad: [], numbers: { net: 0.001, costs: 2.1, benchmark: 0.004, trades: 1 }, changes: [],
    },
    {
      id: 'r0', ts: T - 2 * DAY, by: 'rules', summary: 'Ether kreeg een andere regel.', good: ['De nieuwe regel deed het ook op ongeziene candles beter.'], bad: [], numbers: { net: 0.002, costs: 3, benchmark: -0.001, trades: 2 },
      changes: [{ id: 'c1', kind: 'switch_rule', market: 'ETH/EUR', before: { rule: 'momentum', params: { lookback: 20 } }, after: { rule: 'donchian', params: { entry: 20, exit: 10 } }, reason: 'Donchian haalde +0,4% waar Momentum -0,6% haalde.', status: 'accepted', effect: 'Sindsdien 3 trades en +0,2%.' }],
    },
  ],
  log: Array.from({ length: 45 }, (_, i) => ({ ts: T - i * 900, market: i % 4 ? 'BTC/EUR' : null, kind: i === 0 ? 'review' as const : 'look' as const, text: i === 0 ? 'Teruggekeken op de dag.' : `Candle ${i} bekeken, niets te doen.` })),
}

export const pilot: Pilot = {
  running: true, enabled: true, settings, revision: 7, report, updated_at: '2026-12-24T12:05:00Z', started_at: '2026-11-01T10:00:00Z',
  instructions: '## Doel\nEerlijk leren of een regel werkt.\n\n- Wees zuinig met wisselen.', disclaimer: 'Papier, geen echt geld, geen advies',
  limits: {
    budget: { min: 1000, max: 100_000 }, risk_per_trade: { min: 0.0025, max: 0.01 }, max_exposure: { min: 0.1, max: 1 }, max_positions: { min: 1, max: 6 },
    daily_loss: { min: 0.01, max: 0.05 }, max_drawdown: { min: 0.05, max: 0.3 }, intraday_only: ['opening_range', 'vwap_reversion'],
  },
}

const base = { status: 'done' as const, progress: 1, error: null, by: 'Mila', created_at: '2026-12-24T09:00:00Z', finished_at: '2026-12-24T09:04:00Z' }
export const trial: TrialJob = { ...base, uuid: 't1', kind: 'trial', title: 'Proefrit swing', input: settings, result: { ...report, status: 'stopped', positions: [] } }
export const test: TestJob = {
  ...base, uuid: 'x1', kind: 'test', title: 'EMA-trend op BTC/EUR', input: { strategy: 'ema_trend', market: 'BTC/EUR', timeframe: '1d', side: 'long', params: null },
  result: { ...labResult, side: 'long', report_text: '# EMA-trend op BTC/EUR\n\nDe regel deed 41 trades.\n\n- Er is geen bewijs dat hij werkt.' },
}
export const listed = <T extends { result?: unknown }>(jobs: T[]) => ({ data: jobs.map(({ result: _gone, ...job }) => job), total: jobs.length, current_page: 1, last_page: 1 })

export const stats: CandleStats = {
  made_at: '2026-12-24T05:10:00Z',
  results: [
    { pattern: 'hammer', timeframe: '1d', count: 41, mean_move: 0.002, baseline: 0.001, difference: 0.001, interval: [-0.004, 0.006], verdict: 'none', why: 'De marge loopt van onder tot boven nul.' },
    { pattern: 'hammer', timeframe: '1h', count: 0, mean_move: null, baseline: null, difference: null, interval: null, verdict: 'none', why: 'Dit patroon kwam niet voor.' },
  ],
}
