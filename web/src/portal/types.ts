import type { Text } from '../worlds/text'
import type { Role as TeamRole } from '../worlds/worlds'

export type Paginated<T> = { data: T[]; total: number; current_page: number; last_page: number }
export type Ability = 'approve-actions' | 'manage-knowledge' | 'generate-reports' | 'manage-users' | 'manage-forms' | 'export-data' | 'manage-agents' | 'send-documents' | 'run-teams'
export type Role = 'viewer' | 'manager' | 'director' | 'owner'
/** What a person may do inside one department. Without a level the department is locked for them. */
export type Level = 'view' | 'edit' | 'lead'
export type Levels = Partial<Record<string, Level>>
export type User = { id: number; name: string; email: string; role: Role; abilities: Ability[]; departments?: Levels }

export type Action = {
  id: number
  type: 'chat_handoff' | 'email_reply' | 'kb_suggestion'
  status: 'pending' | 'approved' | 'rejected' | 'done'
  proposed_by: string
  reason: string | null
  created_at: string
  payload: {
    conversation_id?: number
    question?: string
    suggested_reply?: string
    contact_submission_id?: number
    to?: string
    subject?: string
    title?: string
    body?: string
    hint?: string
  }
}

export type ChatMessage = { id: number; role: 'visitor' | 'bot' | 'owner'; text: string; created_at: string }
export type Conversation = { id: number; status: string; visitor_name: string | null; visitor_email: string | null; message_count: number; created_at: string; messages?: ChatMessage[] }
export type FormStatus = 'new' | 'in_progress' | 'answered' | 'closed' | 'spam'
export type Assignee = { id: number; name: string }
export type FormItem = {
  id: number; form: 'contact' | 'handoff'; status: FormStatus; name: string; email: string; message: string
  created_at: string; updated_at: string; conversation_id: number | null; assigned_to: Assignee | null
  actions?: { id: number; type: string; status: string }[]
}
export type FormCounts = Record<FormStatus | 'mine' | 'unassigned', number>
/** `department` is the key it belongs to; null is general, for every department. */
export type Knowledge = { id: number; title: string; body: string; category: string; is_active: boolean; department?: string | null }
export type AgentEvent = { id: number; agent: string; type: string; summary: string; created_at: string }
export type Report = { id: number; date: string; body: string }

// Company register (GET /api/company, /api/departments/{key}, /api/agents/{key}).
export type ToolStatus = 'connected' | 'internal' | 'not_connected'
export type AgentStatus = 'running' | 'ready' | 'needs_tool'
export type LockReason = 'veiligheid' | 'wettelijk'
export type KnowledgeKind = 'faq' | 'sop' | 'pricing' | 'brand_voice' | 'policy' | 'contract'
export type CompanyTool = { key: string; name: string; status: ToolStatus; note: string | null }
export type DepartmentSummary = {
  key: string; name: string; mission: string; accent: string; for_sale: boolean; total: number; enabled: number
  status: Record<AgentStatus, number>; pending_approvals: number; access: Level
}
/** All that someone without a level gets to see. */
export type LockedDepartment = { key: string; name: string; accent: string; for_sale: boolean; access: null }
export type Company = {
  tools: CompanyTool[]
  claude: { agents_total: number; agents_enabled: number; agents_running: number }
  departments: (DepartmentSummary | LockedDepartment)[]
  knowledge: Record<KnowledgeKind, number>
}
/** Five roles that pass a job on, plus specialists. */
export type AgentRole = TeamRole | 'specialist'
export type AgentSummary = {
  key: string; slug: string; role: AgentRole; name: string; job: string; trigger: string; tools: string[]
  needs_approval: boolean; status: AgentStatus; enabled: boolean; locked: boolean; locked_reason: LockReason | null
  last_run_at: string | null
}
export type Handbook = { body: string; updated_at: string | null; updated_by: string | null }
export type DepartmentDetail = {
  department: { key: string; name: string; mission: string }
  agents: AgentSummary[]
  access: Level
  handbook: Handbook | null
  counts: { board: number; files: number; knowledge: number; runs_review: number }
  /** Null while nobody wrote a text of their own for the site. */
  page: { published_at: string | null; has_draft: boolean } | null
}

// The board of a department (/api/departments/{key}/items).
export type ItemStatus = 'idea' | 'busy' | 'done'
export type ItemKind = 'note' | 'link' | 'file'
export type Item = {
  id: number; kind: ItemKind; title: string; body: string | null; url: string | null
  file: { name: string; size: number; mime: string } | null
  status: ItemStatus; position: number; created_by: string | null; updated_at: string
}
/** GET /api/departments/{key}/items?deleted=1: can still come back, until 30 days after `deleted_at`. */
export type DeletedItem = Item & { deleted_at: string }

/** The site text of a department (/api/departments/{key}/page). `version` goes back with every save. */
export type SitePage = { draft: Text | null; published: Text | null; published_at: string | null; published_by: string | null; version: number }

/** One person at a department (/api/departments/{key}/access). `fixed`: the level comes with the role. */
export type Member = { user_id: number; name: string; email?: string; role: Role; level: Level | null; fixed: boolean }
export type AgentDetail = {
  agent: AgentSummary & { department: string; workflow: string; workflow_edited_at: string | null }
  events: { id: number; type: string; summary: string; created_at: string }[]
}

// Paper trading desk (GET /api/trading). Money values are strings with 2 decimals; prices and sizes are strings.
type PositionBase = {
  id: number; pair: string; side: 'long' | 'short'; agent: string; size: string; entry_price: string
  stop_price: string; target_price: string | null; fees: string; open_reason: string; opened_at: string
}
export type OpenPosition = PositionBase & { mark_price: string; unrealised_pnl: string }
export type ClosedPosition = PositionBase & { exit_price: string; pnl: string; close_reason: string; closed_at: string }
export type Trading = {
  account: {
    currency: string; starting_equity: string; cash: string; equity: string
    pnl_today: string; pnl_total: string; halted_until: string | null
  }
  positions_open: OpenPosition[]
  positions_closed: ClosedPosition[]
  equity_curve: { at: string; equity: string }[]
  news: { state: 'quiet' | 'loud'; since: string | null; headlines: { title: string; url: string; at: string }[] } | null
  risk: { daily_loss_used: number; daily_loss_limit: number; exposure: number; exposure_cap: number } | null
  /** The lock fields are optional here: the contract leaves them out of this list, so the page falls back to the spec's locks. */
  agents: { key: string; name: string; enabled: boolean; locked?: boolean; locked_reason?: LockReason | null }[]
  disclaimer: string
  /** Time of the last known prices; stale when an open position has no price from the last 10 minutes. */
  marks_at?: string | null
  marks_stale?: boolean
}

// Team runs (GET /api/team-runs, /api/team-runs/{uuid}). The list leaves out steps and result.
export type RunStatus = 'queued' | 'running' | 'review' | 'approved' | 'rejected' | 'failed'
export type RunStep = {
  position: number; role: TeamRole; agent: string; status: 'waiting' | 'running' | 'done' | 'failed'
  output: string | null; verdict: 'approved' | 'revise' | null; started_at: string | null; finished_at: string | null
}
export type RunRow = {
  uuid: string; department: string; title: string; brief: string; status: RunStatus
  error: string | null; created_at: string; finished_at: string | null
  /** Why it was rejected. */
  decision_note?: string | null; decided_at?: string | null
}
export type Run = RunRow & { result: string | null; steps: RunStep[] }

// Strategy lab (GET /api/trading/lab, /api/trading/lab/{id}). Paper only.
export type Verdict = 'none' | 'weak' | 'strong_so_far'
export type Timeframe = '15m' | '1h' | '4h' | '1d'
/** Unix seconds, milliseconds or an ISO string; see toMs() in lab/lab.ts. */
export type Stamp = number | string
export type LabRow = {
  id: string; strategy: string; name: string; rule: string; pair: string; timeframe: Timeframe; side: 'long' | 'long_short'
  from: string; to: string; params: Record<string, number | string>; combinations: number
  net_return: number; benchmark_return: number; max_drawdown: number; benchmark_drawdown: number; trades: number; win_rate: number | null
  profit_factor: number | null; sharpe: number | null; mean_trade: number | null; interval: [number, number] | null; verdict: Verdict; why: string
}
export type Candle = [at: Stamp, open: number, high: number, low: number, close: number]
export type LabTrade = { side: 'long' | 'short'; in_ts: Stamp; in_price: number; out_ts: Stamp; out_price: number; net: number }
export type LabResult = LabRow & { candles: Candle[]; trades_list: LabTrade[]; equity: [at: Stamp, strategy: number, benchmark: number][] }
export type Lab = { made_at: string | null; disclaimer: string; results: LabRow[] }

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('nl-NL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(iso))
