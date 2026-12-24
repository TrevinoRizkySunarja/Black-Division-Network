import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { AgentScreen } from '../src/screens/AgentScreen'
import { CompanyScreen } from '../src/screens/CompanyScreen'
import { DepartmentScreen } from '../src/screens/DepartmentScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})

const ME = {
  director: { id: 1, name: 'Dirk', role: 'director', abilities: ['approve-actions', 'manage-agents'] },
  owner: { id: 2, name: 'Trevino', role: 'owner', abilities: ['approve-actions', 'manage-users', 'manage-agents'] },
  manager: { id: 3, name: 'Mila', role: 'manager', abilities: ['approve-actions', 'manage-forms'] },
  viewer: { id: 4, name: 'Kijker', role: 'viewer', abilities: [] },
}
const meRoute = (role: keyof typeof ME) => ({ path: '/api/me', body: ME[role] })

// Shapes follow the JSON contract in docs/superpowers/plans/2026-12-22-company-map-and-trading-desk.md.
const company = {
  tools: [
    { key: 'inbox', name: 'Inbox', status: 'internal', note: 'Chat en formulieren van de website' },
    { key: 'calendar', name: 'Agenda', status: 'not_connected', note: null },
    { key: 'payments', name: 'Betalingen', status: 'connected', note: null },
  ],
  claude: { agents_total: 41, agents_enabled: 40, agents_running: 10 },
  departments: [
    { key: 'sales', name: 'Sales', mission: 'Nieuwe klanten vinden.', total: 5, enabled: 5, status: { running: 0, ready: 4, needs_tool: 1 }, pending_approvals: 0 },
    { key: 'customer', name: 'Klant', mission: 'Klanten snel helpen.', total: 5, enabled: 4, status: { running: 3, ready: 2, needs_tool: 0 }, pending_approvals: 1 },
    { key: 'trading', name: 'Trading (papier)', mission: 'Oefenen met nepgeld.', total: 6, enabled: 6, status: { running: 6, ready: 0, needs_tool: 0 }, pending_approvals: 0 },
  ],
  knowledge: { faq: 12, sop: 0, pricing: 2, brand_voice: 1, policy: 1, contract: 0 },
}

const agent = (over: Record<string, unknown>) => ({
  tools: [], needs_approval: false, status: 'running', enabled: true, locked: false, locked_reason: null, last_run_at: null, trigger: 'elke minuut', ...over,
})
const tradingDept = {
  department: { key: 'trading', name: 'Trading (papier)', mission: 'Oefenen met nepgeld op BTC en ETH.' },
  agents: [
    agent({ key: 'trading.entry', slug: 'entry', name: 'Entry', job: 'Opent een positie als de trend draait.' }),
    agent({ key: 'trading.risk', slug: 'risk', name: 'Risk', job: 'Bewaakt de limieten en heeft een veto.', locked: true, locked_reason: 'veiligheid' }),
  ],
}
const salesDept = {
  department: { key: 'sales', name: 'Sales', mission: 'Nieuwe klanten vinden.' },
  agents: [
    agent({ key: 'sales.opener', slug: 'opener', name: 'Opener', job: 'Schrijft de eerste mail.', trigger: 'nieuwe lead', tools: ['inbox', 'crm'], needs_approval: true, status: 'ready', enabled: false }),
    agent({ key: 'sales.prospector', slug: 'prospector', name: 'Prospector', job: 'Maakt een lijst van lokale bedrijven.', trigger: 'elke maandag', status: 'needs_tool' }),
  ],
}
const backofficeDept = {
  department: { key: 'backoffice', name: 'Backoffice', mission: 'Geld en papierwerk op orde.' },
  agents: [
    agent({ key: 'backoffice.archivist', slug: 'archivist', name: 'Archivist', job: 'Ruimt oude gegevens op volgens de AVG.', trigger: 'elke nacht', locked: true, locked_reason: 'wettelijk' }),
  ],
}

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})

describe('CompanyScreen', () => {
  it('company screen lists departments with counts', async () => {
    const api = mockFetch([meRoute('viewer'), { path: '/api/company', body: company }])
    await renderApp(<CompanyScreen />)

    expect(await screen.findByText('Klant')).toBeTruthy()
    expect(screen.getByText('Sales')).toBeTruthy()
    expect(screen.getByText('Trading (papier)')).toBeTruthy()
    // Agent counts per status (zeros left out), enabled count and pending approvals.
    expect(screen.getByText('workflow klaar · 4')).toBeTruthy()
    expect(screen.getByText('wacht op tool · 1')).toBeTruthy()
    expect(screen.getByText('draait · 3')).toBeTruthy()
    expect(screen.getByText('draait · 6')).toBeTruthy()
    expect(screen.getByText('4 van 5 aan')).toBeTruthy()
    expect(screen.getByText('Wacht op goedkeuring · 1')).toBeTruthy()
    // Tools row with honest statuses, the Claude tile and the knowledge strip.
    expect(screen.getByLabelText('Inbox: eigen bouw')).toBeTruthy()
    expect(screen.getByLabelText('Agenda: niet gekoppeld')).toBeTruthy()
    expect(screen.getByLabelText('Betalingen: gekoppeld')).toBeTruthy()
    expect(screen.getByText('41 agents · 40 aan · 10 draaien')).toBeTruthy()
    expect(screen.getByLabelText('FAQ: 12')).toBeTruthy()
    expect(screen.getByLabelText('Toon: 1')).toBeTruthy()
    expect(screen.getByLabelText('Contracten: 0')).toBeTruthy()
    expect(api.callsTo('/api/company')[0].headers.Authorization).toBe('Bearer 1|abc')
  })

  it('opens a department on press', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/company', body: company }])
    await renderApp(<CompanyScreen />)
    await fireEvent.press(await screen.findByText('Klant'))
    expect(router.push).toHaveBeenCalledWith('/company/customer')
  })

  it('shows an error state', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/company', status: 500, body: {} }])
    await renderApp(<CompanyScreen />)
    expect(await screen.findByText(/kon het bedrijf niet laden/i)).toBeTruthy()
  })
})

describe('DepartmentScreen', () => {
  it('lists agents with job, trigger, approval flag and Dutch status labels', async () => {
    const api = mockFetch([meRoute('viewer'), { path: '/api/departments/sales', body: salesDept }])
    await renderApp(<DepartmentScreen departmentKey="sales" />)

    expect(await screen.findByText('Opener')).toBeTruthy()
    expect(screen.getByText('Nieuwe klanten vinden.')).toBeTruthy()
    expect(screen.getByText('Schrijft de eerste mail.')).toBeTruthy()
    expect(screen.getByText('Wanneer: nieuwe lead')).toBeTruthy()
    expect(screen.getByText('Goedkeuring nodig')).toBeTruthy()
    expect(screen.getByText('workflow klaar')).toBeTruthy()
    expect(screen.getByText('wacht op tool')).toBeTruthy()
    expect(screen.getByText('uit')).toBeTruthy()
    expect(api.callsTo('/api/departments/sales')).toHaveLength(1)
  })

  it.each([
    ['director', true],
    ['owner', true],
    ['manager', false],
    ['viewer', false],
  ] as const)('department screen shows agents, switch only for director/owner (%s)', async (role, hasSwitch) => {
    const api = mockFetch([meRoute(role), { path: '/api/departments/trading', body: tradingDept }])
    await renderApp(<DepartmentScreen departmentKey="trading" />)

    expect(await screen.findByText('Entry')).toBeTruthy()
    expect(screen.getByText('Risk')).toBeTruthy()
    await waitFor(() => expect(api.callsTo('/api/me')).toHaveLength(1))
    if (hasSwitch) {
      expect(await screen.findByRole('switch', { name: 'Entry aan/uit' })).toBeTruthy()
    } else {
      await waitFor(() => expect(screen.getByText(/alleen lezen/i)).toBeTruthy())
      expect(screen.queryAllByRole('switch')).toHaveLength(0)
    }
  })

  it('director toggles an agent (PATCH body {enabled:false})', async () => {
    const api = mockFetch([
      meRoute('director'),
      { path: '/api/departments/trading', body: tradingDept },
      { method: 'PATCH', path: '/api/agents/trading.entry', body: { agent: { ...tradingDept.agents[0], enabled: false } }, delay: 50 },
    ])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    const sw = await screen.findByRole('switch', { name: 'Entry aan/uit' })

    await act(async () => {
      void fireEvent(sw, 'valueChange', false)
      void fireEvent(sw, 'valueChange', false)
    })

    await waitFor(() => expect(api.callsTo('/api/agents/trading.entry', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/agents/trading.entry', 'PATCH')[0].body).toEqual({ enabled: false })
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Entry aan/uit' }).props.value).toBe(false))
  })

  it('a locked agent shows a disabled switch with "vergrendeld" and sends nothing', async () => {
    const api = mockFetch([meRoute('owner'), { path: '/api/departments/trading', body: tradingDept }])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    const sw = await screen.findByRole('switch', { name: 'Risk aan/uit' })

    expect(screen.getByText('vergrendeld: veiligheid')).toBeTruthy()
    expect(sw.props.accessibilityState?.disabled ?? sw.props.disabled).toBe(true)
    await fireEvent(sw, 'valueChange', false)
    expect(api.callsTo('/api/agents/trading.risk', 'PATCH')).toHaveLength(0)
  })

  it('shows the legal lock reason the API gives', async () => {
    mockFetch([meRoute('director'), { path: '/api/departments/backoffice', body: backofficeDept }])
    await renderApp(<DepartmentScreen departmentKey="backoffice" />)
    const sw = await screen.findByRole('switch', { name: 'Archivist aan/uit' })

    expect(screen.getByText('vergrendeld: wettelijk')).toBeTruthy()
    expect(sw.props.accessibilityState?.disabled ?? sw.props.disabled).toBe(true)
  })

  it('greys out a locked switch instead of showing it in the accent colour', async () => {
    mockFetch([meRoute('owner'), { path: '/api/departments/trading', body: tradingDept }])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    const open = await screen.findByRole('switch', { name: 'Entry aan/uit' })
    const locked = screen.getByRole('switch', { name: 'Risk aan/uit' })

    // Android keeps an explicit track colour on a disabled switch, so the grey has to come from us.
    expect(locked.props.onTintColor).not.toBe(open.props.onTintColor)
    expect(locked.props.thumbTintColor).not.toBe(open.props.thumbTintColor)
  })

  it('says it is paper on the trading department, also while it fails to load, and only there', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/departments/trading', status: 500, body: {} }, { path: '/api/departments/sales', body: salesDept }])
    const trading = await renderApp(<DepartmentScreen departmentKey="trading" />)
    expect(await screen.findByText(/kon de afdeling niet laden/i)).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText('Papier, geen echt geld, geen advies')).toBeTruthy()
    await trading.unmount()

    await renderApp(<DepartmentScreen departmentKey="sales" />)
    expect(await screen.findByText('Opener')).toBeTruthy()
    expect(screen.queryByText('PAPIER')).toBeNull()
  })

  it('a refused toggle shows a message and keeps the switch on', async () => {
    mockFetch([
      meRoute('director'),
      { path: '/api/departments/trading', body: tradingDept },
      { method: 'PATCH', path: '/api/agents/trading.entry', status: 422, body: { message: 'Locked.' } },
    ])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    await fireEvent(await screen.findByRole('switch', { name: 'Entry aan/uit' }), 'valueChange', false)

    expect(await screen.findByText(/Entry omzetten lukte niet/)).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Entry aan/uit' }).props.value).toBe(true)
  })

  it('after a time-out it shows what the server really did', async () => {
    mockFetch([
      meRoute('director'),
      { path: '/api/departments/trading', body: tradingDept },
      { method: 'PATCH', path: '/api/agents/trading.entry', status: 504, body: {} },
    ])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    const sw = await screen.findByRole('switch', { name: 'Entry aan/uit' })

    // The switch went through on the server, only the answer got lost.
    const api = mockFetch([
      { path: '/api/departments/trading', body: { ...tradingDept, agents: [{ ...tradingDept.agents[0], enabled: false }, tradingDept.agents[1]] } },
      { method: 'PATCH', path: '/api/agents/trading.entry', status: 504, body: {} },
    ])
    await fireEvent(sw, 'valueChange', false)

    await waitFor(() => expect(screen.getByRole('switch', { name: 'Entry aan/uit' }).props.value).toBe(false))
    expect(api.callsTo('/api/departments/trading')).toHaveLength(1)
    expect(screen.queryByText(/lukte niet/)).toBeNull()
  })

  it('says it is unsure when the real state cannot be loaded either', async () => {
    mockFetch([meRoute('director'), { path: '/api/departments/trading', body: tradingDept }])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    const sw = await screen.findByRole('switch', { name: 'Entry aan/uit' })
    mockFetch([
      { path: '/api/departments/trading', status: 500, body: {} },
      { method: 'PATCH', path: '/api/agents/trading.entry', status: 504, body: {} },
    ])
    await fireEvent(sw, 'valueChange', false)

    const notice = await screen.findByText('Onbekend of Entry is omgezet. Trek omlaag om de stand op te halen.')
    expect(notice.props.accessibilityLiveRegion).toBe('polite')
    expect(screen.queryByText(/omzetten lukte niet/)).toBeNull()
  })

  it('opens an agent on press', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/departments/trading', body: tradingDept }])
    await renderApp(<DepartmentScreen departmentKey="trading" />)
    await fireEvent.press(await screen.findByText('Entry'))
    expect(router.push).toHaveBeenCalledWith('/agent/trading.entry')
  })

  it('shows an error state', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/departments/nope', status: 404, body: {} }])
    await renderApp(<DepartmentScreen departmentKey="nope" />)
    expect(await screen.findByText(/kon de afdeling niet laden/i)).toBeTruthy()
  })
})

describe('AgentScreen', () => {
  const detail = {
    agent: {
      ...tradingDept.agents[0],
      department: 'trading',
      workflow_edited_at: '2026-12-22T10:00:00Z',
      workflow: '## Doel\nDe trend volgen met **papiergeld**.\n\n## Stappen\n- Lees de 5-minuten candles\n- Open bij een kruising van EMA20 en EMA50\n\n## Grenzen\nNooit echte orders; alleen papier.',
    },
    events: [{ id: 9, type: 'trading.opened', summary: 'Long BTC/EUR geopend', created_at: '2026-12-22T09:00:00Z' }],
  }

  it('agent screen shows workflow', async () => {
    const api = mockFetch([meRoute('viewer'), { path: '/api/agents/trading.entry', body: detail }])
    await renderApp(<AgentScreen agentKey="trading.entry" />)

    expect(await screen.findByText('Doel')).toBeTruthy()
    expect(screen.getByText('Entry')).toBeTruthy()
    expect(screen.getByText('Opent een positie als de trend draait.')).toBeTruthy()
    expect(screen.getByText('De trend volgen met papiergeld.')).toBeTruthy()
    expect(screen.getByText('Stappen')).toBeTruthy()
    expect(screen.getByText(/Open bij een kruising van EMA20 en EMA50/)).toBeTruthy()
    expect(screen.getByText('Nooit echte orders; alleen papier.')).toBeTruthy()
    expect(screen.getByText('Long BTC/EUR geopend')).toBeTruthy()
    expect(screen.getByText(/trading\.opened/)).toBeTruthy()
    expect(screen.getByText(/^Aangepast op/)).toBeTruthy()
    expect(api.callsTo('/api/agents/trading.entry')).toHaveLength(1)
  })

  it('says it is paper on a trading agent, and only there', async () => {
    const opener = { ...detail, agent: { ...detail.agent, ...salesDept.agents[0], department: 'sales' } }
    mockFetch([meRoute('viewer'), { path: '/api/agents/trading.entry', body: detail }, { path: '/api/agents/sales.opener', body: opener }])
    const trading = await renderApp(<AgentScreen agentKey="trading.entry" />)
    expect(await screen.findByText('Entry')).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText('Papier, geen echt geld, geen advies')).toBeTruthy()
    await trading.unmount()

    await renderApp(<AgentScreen agentKey="sales.opener" />)
    expect(await screen.findByText('Opener')).toBeTruthy()
    expect(screen.queryByText('PAPIER')).toBeNull()
  })

  it('names the tools an agent reads as on the map, not by key', async () => {
    const opener = { ...detail, agent: { ...detail.agent, ...salesDept.agents[0], tools: ['inbox', 'calendar', 'books', 'iets_nieuws'], department: 'sales' } }
    mockFetch([meRoute('viewer'), { path: '/api/agents/sales.opener', body: opener }])
    await renderApp(<AgentScreen agentKey="sales.opener" />)
    expect(await screen.findByText('Leest: Inbox, Agenda, Boekhouding, iets_nieuws')).toBeTruthy()
  })

  it('shows an empty event list', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/agents/trading.entry', body: { ...detail, events: [] } }])
    await renderApp(<AgentScreen agentKey="trading.entry" />)
    expect(await screen.findByText(/nog geen gebeurtenissen/i)).toBeTruthy()
  })

  it('shows an error state', async () => {
    mockFetch([meRoute('viewer'), { path: '/api/agents/trading.entry', status: 500, body: {} }])
    await renderApp(<AgentScreen agentKey="trading.entry" />)
    expect(await screen.findByText(/kon de agent niet laden/i)).toBeTruthy()
  })
})
