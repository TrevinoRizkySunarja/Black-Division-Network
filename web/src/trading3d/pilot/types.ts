/** The part of a report of the Pilot that the page shows (agents: trading/pilot, trimmed for this file). */
export type Change = { id: string; kind: string; market: string | null; before: unknown; after: unknown; reason: string; status: 'applied' | 'proposed' | 'accepted' | 'rejected'; effect: string | null }
export type Review = { id: string; ts: number; summary: string; numbers: { net: number; costs: number; benchmark: number; trades: number }; changes: Change[] }
export type Report = {
  disclaimer: string; from: string; to: string
  settings: { risk_per_trade: number; max_drawdown: number; markets: string[] }
  start: number; equity: number; net_return: number; benchmark_return: number; benchmark: string
  max_drawdown: number; costs: number; trades_count: number; why: string
  equity_curve: [ts: number, pilot: number, holding: number][]
  reviews: Review[]
}
export type Risk = 'voorzichtig' | 'gewoon' | 'ruim'
export type Style = 'day' | 'swing' | 'position'
/** `adjust: false`: the Pilot only proposes, a person decides. */
export type Run = { risk: Risk; style: Style; adjust: boolean; report: Report }
