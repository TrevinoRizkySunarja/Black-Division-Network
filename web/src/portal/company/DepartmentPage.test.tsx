import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { DIRECTOR, MANAGER, VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { DepartmentPage } from './DepartmentPage'
import { backoffice, customer, sales } from './fixtures'

const renderPage = (key = 'sales') =>
  renderWithAuth(
    <MemoryRouter initialEntries={[`/portal/company/${key}`]}>
      <Routes><Route path="/portal/company/:key" element={<DepartmentPage />} /></Routes>
    </MemoryRouter>,
  )

const row = (name: string) => screen.getByRole('listitem', { name })

describe('DepartmentPage', () => {
  it('department page lists agents with status labels in Dutch', async () => {
    mockFetch([VIEWER, { path: '/api/departments/sales', body: sales }])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Sales' })).toBeInTheDocument()
    expect(screen.getByText('Nieuwe klanten vinden.')).toBeInTheDocument()
    expect(within(row('Prospector')).getByText('wacht op tool')).toBeInTheDocument()
    expect(within(row('Scorer')).getByText('workflow klaar')).toBeInTheDocument()
    expect(within(row('Logger')).getByText('draait')).toBeInTheDocument()
    expect(within(row('Opener')).getByText('goedkeuring nodig')).toBeInTheDocument()
    expect(within(row('Opener')).getByText('Opener doet één ding.')).toBeInTheDocument()
    expect(within(row('Opener')).getByText(/na score/)).toBeInTheDocument()
    expect(within(row('Scorer')).queryByText('goedkeuring nodig')).not.toBeInTheDocument()
    expect(within(row('Opener')).getByRole('link', { name: 'Opener' })).toHaveAttribute('href', '/portal/agents/sales.opener')
    expect(screen.getByRole('link', { name: /bedrijf/i })).toHaveAttribute('href', '/portal/company')
  })

  it('switch hidden without manage-agents', async () => {
    mockFetch([MANAGER, { path: '/api/departments/sales', body: sales }])
    renderPage()

    await screen.findByRole('heading', { name: 'Sales' })
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
    expect(within(row('Scorer')).getByText('aan')).toBeInTheDocument()
    expect(within(row('Logger')).getByText('uit')).toBeInTheDocument()
  })

  it('director toggles an agent (PATCH body {enabled:false})', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/departments/sales', body: sales }, { method: 'PATCH', path: '/api/agents/sales.scorer', body: {} }])
    const user = userEvent.setup()
    renderPage()

    const toggle = await screen.findByRole('switch', { name: /scorer/i })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)

    await waitFor(() => expect(api.callsTo('/api/agents/sales.scorer', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/agents/sales.scorer', 'PATCH')[0].body).toEqual({ enabled: false })
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
  })

  it('shows the API error and keeps the switch when a toggle is refused', async () => {
    mockFetch([
      DIRECTOR,
      { path: '/api/departments/sales', body: sales },
      { method: 'PATCH', path: '/api/agents/sales.scorer', status: 422, body: { message: 'invalid', errors: { enabled: ['Deze agent kan niet uit.'] } } },
    ])
    const user = userEvent.setup()
    renderPage()

    const toggle = await screen.findByRole('switch', { name: /scorer/i })
    await user.click(toggle)

    expect(await screen.findByRole('alert')).toHaveTextContent('Deze agent kan niet uit.')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  it('locked agents show a disabled switch with vergrendeld and send nothing', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/departments/customer', body: customer }])
    const user = userEvent.setup()
    renderPage('customer')

    const toggle = await screen.findByRole('switch', { name: /commander/i })
    expect(toggle).toBeDisabled()
    expect(within(row('Commander')).getByText('vergrendeld: veiligheid')).toBeInTheDocument()
    await user.click(toggle)
    expect(api.calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)
    expect(screen.getByRole('switch', { name: /triage/i })).toBeEnabled()
  })

  it('the archivist lock reads as a legal lock', async () => {
    mockFetch([VIEWER, { path: '/api/departments/backoffice', body: backoffice }])
    renderPage('backoffice')

    expect(await screen.findByText('vergrendeld: wettelijk')).toBeInTheDocument()
  })

  it('the lock label follows locked_reason from the API', async () => {
    const locked = { ...sales, agents: sales.agents.map((a) => (a.slug === 'scorer' ? { ...a, locked: true, locked_reason: 'wettelijk' as const } : a)) }
    mockFetch([DIRECTOR, { path: '/api/departments/sales', body: locked }])
    renderPage()

    expect(await screen.findByRole('switch', { name: /scorer/i })).toBeDisabled()
    expect(within(row('Scorer')).getByText('vergrendeld: wettelijk')).toBeInTheDocument()
  })

  it('unknown department shows not found', async () => {
    mockFetch([VIEWER, { path: '/api/departments/nope', status: 404, body: { message: 'Not found' } }])
    renderPage('nope')

    expect(await screen.findByRole('alert')).toHaveTextContent(/afdeling niet gevonden/i)
  })
})
