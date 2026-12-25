import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { DIRECTOR, MANAGER, VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { DepartmentPage } from './DepartmentPage'
import { admin, ads, chatbots, tradingTeam } from './fixtures'

const renderPage = (key = 'ads') =>
  renderWithAuth(
    <MemoryRouter initialEntries={[`/portal/company/${key}`]}>
      <Routes><Route path="/portal/company/:key" element={<DepartmentPage />} /></Routes>
    </MemoryRouter>,
  )

const row = (name: string) => screen.getByRole('listitem', { name })

describe('DepartmentPage', () => {
  it('shows the five as one team in role order, with status labels in Dutch', async () => {
    const shuffled = { ...ads, agents: [...ads.agents].reverse() }
    mockFetch([VIEWER, { path: '/api/departments/ads', body: shuffled }])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Advertising' })).toBeInTheDocument()
    expect(screen.getByText('Advertenties met een bron achter elke claim.')).toBeInTheDocument()
    const team = screen.getByRole('region', { name: 'Het team' })
    expect(within(team).getAllByRole('link').map((l) => l.textContent)).toEqual(['Tracker', 'Predictor', 'Commander', 'Maker', 'Reflector'])
    expect(within(team).getByText(/één keer met redenen terugsturen naar de Maker/)).toBeInTheDocument()
    expect(within(row('Predictor')).getByText('wacht op tool')).toBeInTheDocument()
    expect(within(row('Tracker')).getByText('workflow klaar')).toBeInTheDocument()
    expect(within(row('Reflector')).getByText('draait')).toBeInTheDocument()
    expect(within(row('Maker')).getByText('goedkeuring nodig')).toBeInTheDocument()
    expect(within(row('Maker')).getByText('Maker doet één ding.')).toBeInTheDocument()
    expect(within(row('Maker')).getByText(/na het plan/)).toBeInTheDocument()
    expect(within(row('Maker')).getByRole('link', { name: 'Maker' })).toHaveAttribute('href', '/portal/agents/ads.ads_maker')
    expect(screen.getByRole('link', { name: 'Bedrijf' })).toHaveAttribute('href', '/portal/company')
    expect(screen.queryByRole('region', { name: 'Specialisten' })).not.toBeInTheDocument()
  })

  it('leads to its assignments, and says when an agent that is off stops them', async () => {
    mockFetch([MANAGER, { path: '/api/departments/ads', body: ads }])
    renderPage()
    expect(await screen.findByRole('link', { name: 'Nieuwe opdracht' })).toHaveAttribute('href', '/portal/runs?afdeling=ads&nieuw=ads')
    expect(screen.getByRole('link', { name: 'Alle opdrachten' })).toHaveAttribute('href', '/portal/runs?afdeling=ads')
    expect(screen.getByText('Reflector staat uit. Zolang dat zo is, kan er geen opdracht starten.')).toBeInTheDocument()
  })

  it('trading has no assignments: it leads to the desk and the lab, on paper', async () => {
    mockFetch([DIRECTOR, { path: '/api/departments/trading', body: tradingTeam }])
    renderPage('trading')
    expect(await screen.findByRole('link', { name: 'Naar het strategielab' })).toHaveAttribute('href', '/portal/trading/lab')
    expect(screen.queryByRole('link', { name: /opdracht/i })).not.toBeInTheDocument()
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent('Papier, geen echt geld, geen advies')
    const others = screen.getByRole('region', { name: 'Specialisten' })
    expect(within(others).getAllByRole('link').map((l) => l.textContent)).toEqual(['Entry', 'Risk'])
  })

  it('switch hidden without manage-agents', async () => {
    mockFetch([MANAGER, { path: '/api/departments/ads', body: ads }])
    renderPage()

    await screen.findByRole('heading', { name: 'Advertising' })
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
    expect(within(row('Tracker')).getByText('aan')).toBeInTheDocument()
    expect(within(row('Reflector')).getByText('uit')).toBeInTheDocument()
  })

  it('director toggles an agent (PATCH body {enabled:false})', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/departments/ads', body: ads }, { method: 'PATCH', path: '/api/agents/ads.ads_tracker', body: {} }])
    const user = userEvent.setup()
    renderPage()

    const toggle = await screen.findByRole('switch', { name: /tracker/i })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)

    await waitFor(() => expect(api.callsTo('/api/agents/ads.ads_tracker', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/agents/ads.ads_tracker', 'PATCH')[0].body).toEqual({ enabled: false })
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
  })

  it('shows the API error and keeps the switch when a toggle is refused', async () => {
    mockFetch([
      DIRECTOR,
      { path: '/api/departments/ads', body: ads },
      { method: 'PATCH', path: '/api/agents/ads.ads_tracker', status: 422, body: { message: 'invalid', errors: { enabled: ['Deze agent kan niet uit.'] } } },
    ])
    const user = userEvent.setup()
    renderPage()

    const toggle = await screen.findByRole('switch', { name: /tracker/i })
    await user.click(toggle)

    expect(await screen.findByRole('alert')).toHaveTextContent('Deze agent kan niet uit.')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('locked agents show a disabled switch with vergrendeld and send nothing', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/departments/chatbots', body: chatbots }])
    const user = userEvent.setup()
    renderPage('chatbots')

    const toggle = await screen.findByRole('switch', { name: /commander/i })
    expect(toggle).toBeDisabled()
    expect(within(row('Commander')).getByText('vergrendeld: veiligheid')).toBeInTheDocument()
    await user.click(toggle)
    expect(api.calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)
    expect(screen.getByRole('switch', { name: /maker/i })).toBeEnabled()
  })

  it('the archivist lock reads as a legal lock', async () => {
    mockFetch([VIEWER, { path: '/api/departments/admin', body: admin }])
    renderPage('admin')

    expect(await screen.findByText('vergrendeld: wettelijk')).toBeInTheDocument()
  })

  it('the lock label follows locked_reason from the API', async () => {
    const locked = { ...ads, agents: ads.agents.map((a) => (a.slug === 'ads_tracker' ? { ...a, locked: true, locked_reason: 'wettelijk' as const } : a)) }
    mockFetch([DIRECTOR, { path: '/api/departments/ads', body: locked }])
    renderPage()

    expect(await screen.findByRole('switch', { name: /tracker/i })).toBeDisabled()
    expect(within(row('Tracker')).getByText('vergrendeld: wettelijk')).toBeInTheDocument()
  })

  it('unknown department shows not found', async () => {
    mockFetch([VIEWER, { path: '/api/departments/nope', status: 404, body: { message: 'Not found' } }])
    renderPage('nope')

    expect(await screen.findByRole('alert')).toHaveTextContent(/afdeling niet gevonden/i)
  })
})
