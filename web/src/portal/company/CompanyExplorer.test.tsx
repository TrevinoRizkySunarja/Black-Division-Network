import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch, type Route } from '../../test/fetch'
import { CompanyPage } from './CompanyPage'
import { backoffice, company, customer, sales } from './fixtures'

const empty = (key: string) => ({ path: `/api/departments/${key}`, body: { department: { key, name: key, mission: '' }, agents: [] } })
const live: Route[] = [
  VIEWER,
  { path: '/api/company', body: company },
  { path: '/api/departments/sales', body: sales },
  { path: '/api/departments/customer', body: customer },
  { path: '/api/departments/backoffice', body: backoffice },
  ...['deals', 'marketing', 'operations', 'intelligence', 'trading'].map(empty),
]
const Where = () => <output data-testid="url">{useLocation().search}</output>
const renderPage = (entry = '/portal/company') =>
  renderWithAuth(<MemoryRouter initialEntries={[entry]}><CompanyPage /><Where /></MemoryRouter>)

const explorer = () => screen.findByRole('region', { name: 'Hoofdkantoor' }, { timeout: 5000 })

describe('CompanyPage, the headquarters', () => {
  it('shows the live state of all eight departments, with approvals first', async () => {
    const api = mockFetch(live)
    renderPage()

    const hq = await explorer()
    const klant = await within(hq).findByRole('button', { name: /klant/i }, { timeout: 5000 })
    expect(klant).toHaveTextContent('2 te keuren')
    expect(within(hq).getByRole('button', { name: /sales/i })).toHaveTextContent('1 wacht op tool')
    expect(within(hq).getByRole('button', { name: /backoffice/i })).toHaveTextContent('1 draait')
    for (const d of company.departments) expect(api.callsTo(`/api/departments/${d.key}`)).toHaveLength(1)
    // The list view is still there, under it.
    expect(screen.getAllByTestId(/^dept-/)).toHaveLength(8)
  })

  it('opens a department with links to its agents, the department and the inbox', async () => {
    mockFetch(live)
    const user = userEvent.setup()
    renderPage()

    await user.click(await within(await explorer()).findByRole('button', { name: /klant/i }, { timeout: 5000 }))
    const panel = await screen.findByRole('region', { name: 'Klant' })
    expect(within(panel).getByRole('link', { name: 'Commander' })).toHaveAttribute('href', '/portal/agents/customer.commander')
    const commander = within(panel).getByRole('link', { name: 'Commander' }).closest('li')!
    expect(commander).toHaveTextContent('draait')
    expect(commander).toHaveTextContent('vergrendeld')
    expect(within(panel).getByText('2 acties wachten op goedkeuring')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Naar de inbox' })).toHaveAttribute('href', '/portal')
    expect(within(panel).getByRole('link', { name: 'Open afdeling' })).toHaveAttribute('href', '/portal/company/customer')
    expect(screen.getByTestId('url')).toHaveTextContent('?afdeling=customer')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/^$/))
  })

  it('opens the department from the address and shows an agent that is off', async () => {
    mockFetch(live)
    renderPage('/portal/company?afdeling=sales')

    const panel = await screen.findByRole('region', { name: 'Sales' }, { timeout: 5000 })
    expect(within(panel).getByRole('link', { name: 'Logger' }).closest('li')).toHaveTextContent('uitgeschakeld')
    expect(within(panel).queryByRole('link', { name: 'Naar de inbox' })).not.toBeInTheDocument()
  })

  it('keeps the paper disclaimer in the trading department', async () => {
    mockFetch(live)
    renderPage('/portal/company?afdeling=trading')

    const panel = await screen.findByRole('region', { name: 'Trading (papier)' }, { timeout: 5000 })
    expect(within(panel).getByRole('note', { name: 'Papier' })).toHaveTextContent('Papier, geen echt geld, geen advies')
  })

  it('says so when a department does not load, keeps the list, and can try again', async () => {
    const routes: Route[] = [{ path: '/api/departments/sales', status: 500, body: {}, once: true }, ...live]
    mockFetch(routes)
    const user = userEvent.setup()
    renderPage()

    const hq = await explorer()
    expect(await within(hq).findByText(/kaart kon niet laden/i, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getAllByTestId(/^dept-/)).toHaveLength(8)

    await user.click(within(hq).getByRole('button', { name: 'Opnieuw proberen' }))
    expect(await within(hq).findByRole('button', { name: /sales/i }, { timeout: 5000 })).toHaveTextContent('1 wacht op tool')
  })
})
