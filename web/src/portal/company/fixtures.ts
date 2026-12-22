/** Test fixtures in the exact JSON shapes of the plan's contract (GET /api/company, departments, agents, trading). */
import type { AgentDetail, AgentSummary, Company, DepartmentDetail, Trading } from '../types'

const dept = (key: string, name: string, status: { running: number; ready: number; needs_tool: number }, pending = 0) => ({
  key, name, mission: `Missie van ${name}`, total: status.running + status.ready + status.needs_tool,
  enabled: status.running + status.ready + status.needs_tool, status, pending_approvals: pending,
})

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
  claude: { agents_total: 41, agents_enabled: 40, agents_running: 10 },
  departments: [
    dept('sales', 'Sales', { running: 0, ready: 4, needs_tool: 1 }),
    dept('deals', 'Deals', { running: 0, ready: 4, needs_tool: 1 }),
    dept('marketing', 'Marketing', { running: 0, ready: 5, needs_tool: 0 }),
    dept('customer', 'Klant', { running: 3, ready: 2, needs_tool: 0 }, 2),
    dept('operations', 'Operatie', { running: 0, ready: 5, needs_tool: 0 }),
    dept('backoffice', 'Backoffice', { running: 1, ready: 3, needs_tool: 1 }),
    dept('intelligence', 'Intelligence', { running: 0, ready: 2, needs_tool: 3 }),
    dept('trading', 'Trading (papier)', { running: 6, ready: 0, needs_tool: 0 }),
  ],
  knowledge: { faq: 12, sop: 3, pricing: 2, brand_voice: 1, policy: 1, contract: 0 },
}

const agent = (dept: string, slug: string, name: string, extra: Partial<AgentSummary> = {}): AgentSummary => ({
  key: `${dept}.${slug}`, slug, name, job: `${name} doet één ding.`, trigger: 'nieuw formulier', tools: ['crm'],
  needs_approval: false, status: 'ready', enabled: true, locked: false, locked_reason: null, last_run_at: null, ...extra,
})

export const sales: DepartmentDetail = {
  department: { key: 'sales', name: 'Sales', mission: 'Nieuwe klanten vinden.' },
  agents: [
    agent('sales', 'prospector', 'Prospector', { status: 'needs_tool', tools: ['web'] }),
    agent('sales', 'scorer', 'Scorer'),
    agent('sales', 'opener', 'Opener', { needs_approval: true, trigger: 'na score' }),
    agent('sales', 'logger', 'Logger', { status: 'running', enabled: false, last_run_at: '2026-12-22T07:00:00Z' }),
  ],
}

export const customer: DepartmentDetail = {
  department: { key: 'customer', name: 'Klant', mission: 'Elke klantvraag beantwoord.' },
  agents: [
    agent('customer', 'commander', 'Commander', { status: 'running', locked: true, locked_reason: 'veiligheid' }),
    agent('customer', 'triage', 'Triage'),
  ],
}

export const backoffice: DepartmentDetail = {
  department: { key: 'backoffice', name: 'Backoffice', mission: 'De administratie op orde.' },
  agents: [agent('backoffice', 'archivist', 'Archivist', { status: 'running', locked: true, locked_reason: 'wettelijk' })],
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

export const openerDetail: AgentDetail = {
  agent: {
    ...agent('sales', 'opener', 'Opener', { needs_approval: true }),
    department: 'sales',
    workflow_edited_at: '2026-12-22T09:00:00Z',
    workflow: '## Doel\nDe eerste e-mail schrijven.\n\n## Goedkeuring\nNiets verstuurd zonder goedkeuring.',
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
