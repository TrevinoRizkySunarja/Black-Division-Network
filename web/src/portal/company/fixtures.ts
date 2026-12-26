/** Test fixtures in the exact JSON shapes of the plan's contract (GET /api/company, departments, agents, trading). */
import { ROLES, WORLDS, type Role, type WorldKey } from '../../worlds/worlds'
import type { Route } from '../../test/fetch'
import type { AgentDetail, AgentSummary, Company, DepartmentDetail, Trading, Levels } from '../types'

const dept = (key: WorldKey, status: { running: number; ready: number; needs_tool: number }, pending = 0) => {
  const world = WORLDS.find((w) => w.key === key)!
  const total = status.running + status.ready + status.needs_tool
  return { key, name: world.name, mission: `Missie van ${world.name}`, accent: world.accent, for_sale: world.forSale, total, enabled: total, status, pending_approvals: pending, access: 'lead' as const }
}

export const company: Company = {
  tools: [
    { key: 'inbox', name: 'Inbox', status: 'internal', note: 'Chat en formulieren van de website' },
    { key: 'crm', name: 'CRM', status: 'internal', note: 'Wordt in de app gebouwd' },
    { key: 'calendar', name: 'Agenda', status: 'not_connected', note: null },
    { key: 'chat', name: 'Teamchat', status: 'not_connected', note: null },
    { key: 'payments', name: 'Betalingen', status: 'not_connected', note: null },
    { key: 'books', name: 'Boekhouding', status: 'not_connected', note: null },
    { key: 'files', name: 'Bestanden', status: 'internal', note: 'Wordt in de app gebouwd' },
    { key: 'calls', name: 'Bellen', status: 'connected', note: null },
  ],
  claude: { agents_total: 52, agents_enabled: 51, agents_running: 10 },
  departments: [
    dept('chatbots', { running: 3, ready: 2, needs_tool: 0 }, 2),
    dept('software', { running: 0, ready: 5, needs_tool: 0 }),
    dept('growth', { running: 0, ready: 4, needs_tool: 1 }),
    dept('admin', { running: 1, ready: 5, needs_tool: 0 }),
    dept('ads', { running: 0, ready: 4, needs_tool: 1 }),
    dept('faceless', { running: 0, ready: 5, needs_tool: 0 }),
    dept('data', { running: 0, ready: 5, needs_tool: 0 }),
    dept('books', { running: 0, ready: 5, needs_tool: 0 }),
    dept('trading', { running: 11, ready: 0, needs_tool: 0 }),
  ],
  knowledge: { faq: 12, sop: 3, pricing: 2, brand_voice: 1, policy: 1, contract: 0 },
}

const agent = (dept: string, slug: string, name: string, extra: Partial<AgentSummary> = {}): AgentSummary => ({
  key: `${dept}.${slug}`, slug, role: 'specialist', name, job: `${name} doet één ding.`, trigger: 'nieuwe opdracht', tools: ['kennisbank'],
  needs_approval: false, status: 'ready', enabled: true, locked: false, locked_reason: null, last_run_at: null, ...extra,
})
/** The team of five, in role order. */
const team = (dept: string, extra: Partial<Record<Role, Partial<AgentSummary>>> = {}) =>
  ROLES.map(({ key, name }) => agent(dept, `${dept}_${key}`, name, { role: key, ...extra[key] }))

/** What every department answers besides its team. */
export const inside = {
  access: 'lead' as const,
  handbook: { body: '## Grenzen\n\n- Geen claim zonder bron.', updated_at: '2026-12-24T09:00:00Z', updated_by: 'Demo' },
  counts: { board: 0, files: 0, knowledge: 0, runs_review: 0 },
  page: null,
}

export const ads: DepartmentDetail = {
  ...inside,
  department: { key: 'ads', name: 'Advertising', mission: 'Advertenties met een bron achter elke claim.' },
  agents: team('ads', {
    predictor: { status: 'needs_tool', tools: ['web'] },
    maker: { needs_approval: true, trigger: 'na het plan' },
    reflector: { status: 'running', enabled: false, last_run_at: '2026-12-22T07:00:00Z' },
  }),
}

const lock = { status: 'running', locked: true, locked_reason: 'veiligheid' } as const
export const chatbots: DepartmentDetail = {
  ...inside,
  department: { key: 'chatbots', name: 'AI-chatbots', mission: 'Elke klantvraag beantwoord.' },
  agents: team('chatbots', { tracker: { key: 'chatbots.tracker', slug: 'tracker', ...lock }, predictor: { key: 'chatbots.predictor', slug: 'predictor', ...lock }, commander: { key: 'chatbots.commander', slug: 'commander', ...lock } }),
}

export const admin: DepartmentDetail = {
  ...inside,
  department: { key: 'admin', name: 'Administratie', mission: 'De administratie op orde.' },
  agents: [...team('admin'), agent('admin', 'archivist', 'Archivist', { status: 'running', locked: true, locked_reason: 'wettelijk' })],
}

export const tradingTeam: DepartmentDetail = {
  ...inside,
  department: { key: 'trading', name: 'Trading (papier)', mission: 'Handelsregels toetsen met nepgeld.' },
  agents: [...team('trading'), agent('trading', 'entry', 'Entry', { status: 'running' }), agent('trading', 'risk', 'Risk', lock)],
}

export const scalperDetail: AgentDetail = {
  agent: {
    ...agent('trading', 'scalper', 'Scalper', { status: 'running', trigger: 'elke minuut', tools: [] }),
    department: 'trading',
    workflow_edited_at: null,
    workflow: '## Doel\nKleine bewegingen pakken op papier.\n\n## Grenzen\n- nooit echte orders; alleen papier',
  },
  events: [
    { id: 2, type: 'trading.scalper_blocked', summary: 'Scalp overgeslagen: verwachte beweging te klein', created_at: '2026-12-22T08:01:00Z' },
    { id: 1, type: 'trading.opened', summary: 'Long BTC/EUR geopend', created_at: '2026-12-22T08:00:00Z' },
  ],
}

export const makerDetail: AgentDetail = {
  agent: {
    ...agent('ads', 'ads_maker', 'Maker', { role: 'maker', needs_approval: true }),
    department: 'ads',
    workflow_edited_at: '2026-12-22T09:00:00Z',
    workflow: '## Doel\nDe advertentie schrijven.\n\n## Goedkeuring\nNiets verstuurd zonder goedkeuring.',
  },
  events: [],
}

export const trading: Trading = {
  account: {
    currency: 'EUR', starting_equity: '10000.00', cash: '9950.25', equity: '10123.45',
    pnl_today: '-12.30', pnl_total: '123.45', halted_until: null,
  },
  positions_open: [
    {
      id: 7, pair: 'BTC/EUR', side: 'long', agent: 'entry', size: '0.01234567', entry_price: '84000.00000000',
      stop_price: '83500.00000000', target_price: null, mark_price: '84250.00000000', unrealised_pnl: '3.09',
      fees: '2.5900', open_reason: 'EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR', opened_at: '2026-12-22T08:00:00Z',
    },
    {
      id: 8, pair: 'ETH/EUR', side: 'short', agent: 'hedge', size: '0.50000000', entry_price: '3200.00000000',
      stop_price: '3260.00000000', target_price: null, mark_price: '3210.00000000', unrealised_pnl: '-5.00',
      fees: '4.0000', open_reason: 'Netto blootstelling 34%, hedge naar 15%', opened_at: '2026-12-22T08:05:00Z',
    },
  ],
  positions_closed: [
    {
      id: 3, pair: 'BTC/EUR', side: 'long', agent: 'exit', size: '0.01000000', entry_price: '83000.00000000',
      stop_price: '82500.00000000', target_price: null, fees: '4.1600',
      open_reason: 'EMA20 kruist boven EMA50, RSI 61', opened_at: '2026-12-21T20:00:00Z',
      exit_price: '84000.00000000', pnl: '5.84', close_reason: 'Momentum stokt na +0,6R', closed_at: '2026-12-21T22:00:00Z',
    },
  ],
  equity_curve: [
    { at: '2026-12-22T07:00:00Z', equity: '10000.00' },
    { at: '2026-12-22T07:05:00Z', equity: '10050.00' },
    { at: '2026-12-22T07:10:00Z', equity: '10123.45' },
  ],
  news: {
    state: 'loud', since: '2026-12-22T07:30:00Z',
    headlines: [
      { title: 'Exchange halts withdrawals after hack', url: 'https://example.test/a', at: '2026-12-22T07:29:00Z' },
      { title: 'Bad link', url: 'javascript:alert(1)', at: '2026-12-22T07:20:00Z' },
    ],
  },
  risk: { daily_loss_used: 0.012, daily_loss_limit: 0.03, exposure: 0.21, exposure_cap: 0.5 },
  agents: [
    { key: 'trading.entry', name: 'Entry', enabled: true },
    { key: 'trading.scalper', name: 'Scalper', enabled: true },
    { key: 'trading.hedge', name: 'Hedge', enabled: true },
    { key: 'trading.risk', name: 'Risk', enabled: true },
    { key: 'trading.exit', name: 'Exit', enabled: true },
    { key: 'trading.news', name: 'News', enabled: true },
  ],
  disclaimer: 'Papier, geen echt geld, geen advies',
}

/** The same person, with these levels. */
export const withLevels = (person: Route, departments: Levels): Route => ({ ...person, body: { ...(person.body as object), departments } })
/** Everywhere the same level, the way the migration leaves existing people. */
export const everywhere = (person: Route, level: 'view' | 'edit' | 'lead'): Route =>
  withLevels(person, Object.fromEntries(['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'].map((k) => [k, level])))
