/** The Pilot, the tests and the learning material, in the shapes of docs/superpowers/specs/2026-12-26-trading-indepth-design.md. */
import type { LabResult, Stamp, Timeframe, Verdict } from '../types'

export type Style = 'day' | 'swing' | 'position'
export type Settings = {
  budget: number; markets: string[]; style: Style; strategies: string[]; shorts: boolean
  risk_per_trade: number; max_exposure: number; max_positions: number; daily_loss: number; max_drawdown: number
  evidence: 'explore' | 'strict'; adjust: 'auto' | 'ask'; review_every: 'day' | 'week'
}

export type PilotStatus = 'trading' | 'waiting' | 'day_stop' | 'stopped'
export type ChangeStatus = 'applied' | 'proposed' | 'accepted' | 'rejected'
/** What a setting was or became: a number, a word, or a small set of them. */
export type Value = string | number | boolean | null | Value[] | { [key: string]: Value }
export type Change = { id: string; kind: string; market: string | null; before: Value; after: Value; reason: string; status: ChangeStatus; effect: string | null }
export type Review = {
  id: string; ts: Stamp; summary: string; good: string[]; bad: string[]
  numbers: { net: number; costs: number; benchmark: number; trades: number }
  changes: Change[]; by?: 'rules' | 'claude'
}
export type PilotMarket = {
  market: string; timeframe: Timeframe; rule: string | null; rule_name: string | null; params: Record<string, number | string>
  state: 'active' | 'paused' | 'cash'; why: string; price: number | null; trades: number; net: number
}
export type PilotPosition = {
  market: string; side: 'long' | 'short'; rule: string; opened_ts: Stamp; entry: number; stop: number; target: number | null; size: number; value: number; pnl: number
}
export type PilotTrade = {
  market: string; side: 'long' | 'short'; rule: string; in_ts: Stamp; in_price: number; out_ts: Stamp; out_price: number
  size: number; costs: number; pnl: number; net: number; reason: string
}
export type LogKind = 'look' | 'skip' | 'open' | 'close' | 'stop' | 'review' | 'change' | 'halt'
export type PilotReport = {
  disclaimer: string; from: Stamp; to: Stamp; currency: string; settings: Settings; start: number; equity: number; cash: number
  net_return: number; benchmark_return: number; benchmark: string; max_drawdown: number; costs: number; trades_count: number
  win_rate: number | null; mean_trade: number | null; interval: [number, number] | null; verdict: Verdict; why: string
  status: PilotStatus; now: string
  risk: { per_trade: number; setting: number; exposure: number; day_loss: number; drawdown: number }
  markets: PilotMarket[]; positions: PilotPosition[]; trades: PilotTrade[]; equity_curve: [at: Stamp, pilot: number, benchmark: number][]
  reviews: Review[]; log: { ts: Stamp; market: string | null; kind: LogKind; text: string }[]
}
export type Pilot = {
  /** The switch on the page. */
  running: boolean
  /** The switch of agent trading.pilot in the register; off means that the Pilot does nothing. */
  enabled?: boolean
  settings: Settings; revision: number; report: PilotReport | null; updated_at: string | null; started_at?: string | null
  limits?: Record<string, unknown>; instructions?: string | null; disclaimer?: string
}

export type JobStatus = 'queued' | 'running' | 'done' | 'failed'
export type TestInput = { strategy: string; market: string; timeframe: Timeframe; side: 'long' | 'long_short'; params: Record<string, number> | null }
export type TestResult = LabResult & { report_text?: string }
type JobBase = { uuid: string; title: string; status: JobStatus; progress?: number | null; error: string | null; by: string | null; created_at: string; finished_at: string | null }
/** `round`: the report of a round that was closed with a reset. */
export type TrialJob = JobBase & { kind: 'trial' | 'round'; input: Settings; result?: PilotReport | null }
export type TestJob = JobBase & { kind: 'test'; input: TestInput; result?: TestResult | null }
export type Job = TrialJob | TestJob

export type CandleStat = {
  pattern: string; timeframe: Timeframe; count: number; mean_move: number | null; baseline: number | null; difference: number | null
  interval: [number, number] | null; verdict: Verdict; why: string
}
export type CandleStats = { made_at: string | null; results: CandleStat[] }

// The learning material: api/resources/trading/<name>.json.
export type ToolKey = 'size' | 'costs' | 'rr' | 'loss_recovery'
export type Block =
  | { p: string } | { h: string } | { list: string[] } | { example: { title: string; rows: [string, string][] } }
  | { warn: string } | { tool: ToolKey } | { candle: string } | { play: string }
type Checked = { checked_at: string }
export type Source = { title: string; url: string }
export type LessonGroup = 'start' | 'daytrading' | 'stocks' | 'crypto' | 'risk' | 'mind' | 'tax'
export type Lesson = { key: string; title: string; group: LessonGroup; minutes: number; body: Block[] }
export type Row4 = [open: number, high: number, low: number, close: number]
export type Pattern = {
  key: string; name: string; english: string; group: 'one' | 'two' | 'three' | 'more'; claims: 'up' | 'down' | 'undecided'; needs_trend: 'up' | 'down' | 'none'
  rows: Row4[]; mark: [first: number, last: number]; look: string; story: string; claim: string; trap: string
}
export type StrategyInfo = {
  key: string; name: string; kind: 'trend' | 'breakout' | 'reversion' | 'pattern' | 'passive' | 'other'; styles: Style[]; markets: ('crypto' | 'stocks')[]; tested: boolean
  idea: string; rules: { in: string[]; out: string[]; stop: string }; fits: string; fails: string; costs: string; warning: string | null
}
export type Check = { key: string; question: string; why: string; where: string; weight: 1 | 2 | 3; bad: 'yes' | 'no' }
export type Broker = {
  key: string; name: string; type: 'broker' | 'crypto' | 'cfd'; country: string; supervision: string; register_url: string; products: string[]; costs: string
  demo: string | null; api_test: string | null; watch: string; sources: Source[]; checked_at: string
}
export type Course = {
  key: string; name: string; provider: string; stands_for: string; level: string; learn: string[]; cost: string; time: string | null
  credential: string | null; for: string; url: string; checked_at: string
}
export type VideoTopic = 'basics' | 'candles' | 'risk' | 'scams' | 'strategies' | 'stocks' | 'crypto'
export type Video = { id: string; title: string; channel: string; topic: VideoTopic; language: string; why: string; watch_for: string }
export type Service = { key: string; name: string; for: string; get: string[]; needs: string[]; never: string[]; status: 'internal' | 'preparing' | 'possible'; legal: string }
export type Assignment = {
  key: string; title: string; level: 1 | 2 | 3; topic: string; task: string; kind: 'choice' | 'number' | 'open'; question: string
  options?: string[]; answer?: string | number; tolerance?: number; explain: string; links: (string | Source)[]
}
export type Libraries = {
  basics: Checked & { lessons: Lesson[] }
  candles: Checked & { patterns: Pattern[] }
  strategies: Checked & { items: StrategyInfo[] }
  prices: Checked & { topics: { key: string; title: string; body: Block[] }[]; symbols: { symbol: string; name: string; means: string }[] }
  rugpulls: Checked & {
    types: { key: string; name: string; how: string; signs: string[] }[]; checks: Check[]
    cases: { name: string; year: number | string; what: string; lesson: string; source: Source }[]; after: string[]
  }
  brokers: Checked & { note: string; items: Broker[]; choose: string[]; fake: string[] }
  courses: Checked & { items: Course[]; fake: string[] }
  videos: Checked & { items: Video[] }
  ai: Checked & { helps: { title: string; without: string; with: string }[]; cannot: string[]; service: { step: string; ai: string; human: string }[] }
  services: Checked & { items: Service[] }
  assignments: Checked & { items: Assignment[] }
}
export type LibraryName = keyof Libraries
