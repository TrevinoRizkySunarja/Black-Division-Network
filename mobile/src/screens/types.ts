export type Action = {
  id: number
  type: 'chat_handoff' | 'email_reply' | 'kb_suggestion'
  status: string
  proposed_by: string
  reason: string | null
  created_at: string
  payload: { question?: string; suggested_reply?: string; title?: string; body?: string; hint?: string; subject?: string; to?: string }
}
export type Paginated<T> = { data: T[]; total: number }
export type Report = { id: number; date: string; body: string }
export type AgentEvent = { id: number; agent: string; type: string; summary: string; created_at: string }

// Company register (GET /api/company, /api/departments/{key}, /api/agents/{key}).
export type ToolStatus = 'connected' | 'internal' | 'not_connected'
export type AgentStatus = 'running' | 'ready' | 'needs_tool'
export type LockReason = 'veiligheid' | 'wettelijk'
export type CompanyTool = { key: string; name: string; status: ToolStatus; note: string | null }
/** What somebody may do in one department; each level includes the one before it. */
export type Level = 'view' | 'edit' | 'lead'
export type DepartmentSummary = {
  key: string
  name: string
  mission: string
  total: number
  enabled: number
  status: Record<AgentStatus, number>
  pending_approvals: number
  /** Own colour (hex), and whether clients can buy it. Older servers send neither field. */
  accent?: string
  for_sale?: boolean
  /** Older servers leave it out; then the department is open. */
  access?: Level
}
/** A department this person has no level in: it exists, and that is all the server tells. */
export type LockedDepartment = { key: string; name: string; accent?: string; for_sale?: boolean; access: null }
export const isLocked = (d: DepartmentSummary | LockedDepartment): d is LockedDepartment => d.access === null
export type Company = {
  tools: CompanyTool[]
  claude: { agents_total: number; agents_enabled: number; agents_running: number }
  departments: (DepartmentSummary | LockedDepartment)[]
  knowledge: Record<string, number>
}
export type Role = 'tracker' | 'predictor' | 'commander' | 'maker' | 'reflector'
export type AgentSummary = {
  key: string
  slug: string
  /** The five roles form the team; everyone else is a specialist. Older servers leave it out. */
  role?: Role | 'specialist'
  name: string
  job: string
  trigger: string
  tools: string[]
  needs_approval: boolean
  status: AgentStatus
  enabled: boolean
  /** Locked agents cannot be switched off (spec decision 5). */
  locked: boolean
  locked_reason: LockReason | null
  last_run_at: string | null
}
export type DepartmentDetail = {
  department: { key: string; name: string; mission: string; accent?: string }
  agents: AgentSummary[]
  access?: Level
  counts?: { board: number; files: number; knowledge: number; runs_review: number }
}
export type BoardItem = {
  id: number
  kind: 'note' | 'link' | 'file'
  title: string
  body: string | null
  url: string | null
  file: { name: string; size: number; mime: string } | null
  status: 'idea' | 'busy' | 'done'
  position: number
  created_by: string | null
  updated_at: string
}
export type AgentDetail = {
  agent: AgentSummary & { department: string; workflow: string; workflow_edited_at: string | null }
  events: { id: number; type: string; summary: string; created_at: string }[]
}

// Paper trading desk (GET /api/trading). Money, prices and sizes arrive as decimal strings.
export type OpenPosition = {
  id: number
  pair: string
  side: 'long' | 'short'
  agent: string
  size: string
  entry_price: string
  stop_price: string
  target_price: string | null
  mark_price: string
  unrealised_pnl: string
  fees: string
  open_reason: string
  opened_at: string
}
export type ClosedPosition = Omit<OpenPosition, 'mark_price' | 'unrealised_pnl'> & {
  exit_price: string
  pnl: string
  close_reason: string
  closed_at: string
}
export type Trading = {
  account: { currency: string; starting_equity: string; cash: string; equity: string; pnl_today: string; pnl_total: string; halted_until: string | null }
  positions_open: OpenPosition[]
  positions_closed: ClosedPosition[]
  equity_curve: { at: string; equity: string }[]
  news: { state: 'quiet' | 'loud'; since: string | null; headlines: { title: string; url: string; at: string }[] } | null
  risk: { daily_loss_used: number; daily_loss_limit: number; exposure: number; exposure_cap: number } | null
  agents: { key: string; name: string; enabled: boolean }[]
  disclaimer: string
  /** Time of the last live price; null when there never was one. Older servers send neither field. */
  marks_at?: string | null
  /** True: a price is an old quote or the entry price, so equity and open results are not current. */
  marks_stale?: boolean
}

// Team runs (GET /api/team-runs, /api/team-runs/{uuid}): one assignment that goes round a team of five.
export type RunStatus = 'queued' | 'running' | 'review' | 'approved' | 'rejected' | 'failed'
export type RunStep = {
  position: number
  role: Role
  agent: string
  status: 'waiting' | 'running' | 'done' | 'failed'
  output: string | null
  verdict: 'approved' | 'revise' | null
  started_at: string | null
  finished_at: string | null
}
export type RunSummary = {
  uuid: string
  department: string
  title: string
  brief: string
  status: RunStatus
  error: string | null
  /** The owner's reason for a rejection. */
  decision_note?: string | null
  created_at: string
  finished_at: string | null
}
export type Run = RunSummary & { result: string | null; steps: RunStep[] }

// Strategy lab (GET /api/trading/lab, /api/trading/lab/{id}): back tests on paper, only on windows the choice never saw.
export type Verdict = 'none' | 'weak' | 'strong_so_far'
export type LabSummary = {
  id: string
  strategy: string
  name: string
  rule: string
  pair: string
  timeframe: '1h' | '4h' | '1d'
  side: 'long' | 'long_short'
  from: string
  to: string
  params: Record<string, number | string>
  combinations: number
  net_return: number
  benchmark_return: number
  max_drawdown: number
  benchmark_drawdown: number
  trades: number
  win_rate: number | null
  profit_factor: number | null
  sharpe: number | null
  mean_trade: number | null
  interval: [number, number] | null
  verdict: Verdict
  why: string
}
/** Time in seconds, milliseconds or ISO; then open, high, low, close. */
export type Candle = [number | string, number, number, number, number]
export type LabTrade = { side: 'long' | 'short'; in_ts: number | string; in_price: number; out_ts: number | string; out_price: number; net: number }
export type LabResult = LabSummary & { candles: Candle[]; trades_list: LabTrade[]; equity: [number | string, number, number][] }
export type Lab = { made_at: string | null; disclaimer: string; results: LabSummary[] }
