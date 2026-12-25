import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch, type Route } from '../../test/fetch'
import { CompanyPage } from './CompanyPage'
import { admin, ads, chatbots, company } from './fixtures'

const empty = (key: string) => ({ path: `/api/departments/${key}`, body: { department: { key, name: key, mission: '' }, agents: [] } })
const live: Route[] = [
  VIEWER,
  { path: '/api/company', body: company },
  { path: '/api/departments/ads', body: ads },
  { path: '/api/departments/chatbots', body: chatbots },
  { path: '/api/departments/admin', body: admin },
  ...['software', 'growth', 'faceless', 'data', 'books', 'trading'].map(empty),
]
const Where = () => <output data-testid="url">{useLocation().search}</output>
const renderPage = (entry = '/portal/company') =>
  renderWithAuth(<MemoryRouter initialEntries={[entry]}><CompanyPage /><Where /></MemoryRouter>)

const explorer = () => screen.findByRole('region', { name: 'Hoofdkantoor' }, { timeout: 5000 })

describe('CompanyPage, the headquarters', () => {
  it('shows the live state of all nine departments, with approvals first', async () => {
    const api = mockFetch(live)
    renderPage()

    const hq = await explorer()
    const chats = await within(hq).findByRole('button', { name: /chatbots/i }, { timeout: 5000 })
    expect(chats).toHaveTextContent('2 te keuren')
    expect(within(hq).getByRole('button', { name: /advertising/i })).toHaveTextContent('1 wacht op tool')
    expect(within(hq).getByRole('button', { name: /administratie/i })).toHaveTextContent('1 draait')
    for (const d of company.departments) expect(api.callsTo(`/api/departments/${d.key}`)).toHaveLength(1)
    // The list view is still there, under it.
    expect(screen.getAllByTestId(/^dept-/)).toHaveLength(9)
  })

  it('opens a department with links to its agents, the department and the inbox', async () => {
    mockFetch(live)
    const user = userEvent.setup()
    renderPage()

    await user.click(await within(await explorer()).findByRole('button', { name: /chatbots/i }, { timeout: 5000 }))
    const panel = await screen.findByRole('region', { name: 'AI-chatbots' })
    expect(within(panel).getByRole('link', { name: 'Commander' })).toHaveAttribute('href', '/portal/agents/chatbots.commander')
    const commander = within(panel).getByRole('link', { name: 'Commander' }).closest('li')!
    expect(commander).toHaveTextContent('draait')
    expect(commander).toHaveTextContent('vergrendeld')
    expect(within(panel).getByText('2 acties wachten op goedkeuring')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Naar de inbox' })).toHaveAttribute('href', '/portal')
    expect(within(panel).getByRole('link', { name: 'Open afdeling' })).toHaveAttribute('href', '/portal/company/chatbots')
    expect(screen.getByTestId('url')).toHaveTextContent('?afdeling=chatbots')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/^$/))
  })

  it('opens the department from the address and shows an agent that is off', async () => {
    mockFetch(live)
    renderPage('/portal/company?afdeling=ads')

    const panel = await screen.findByRole('region', { name: 'Advertising' }, { timeout: 5000 })
    expect(within(panel).getByRole('link', { name: 'Reflector' }).closest('li')).toHaveTextContent('uitgeschakeld')
    expect(within(panel).queryByRole('link', { name: 'Naar de inbox' })).not.toBeInTheDocument()
  })

  it('keeps the paper disclaimer in the trading department', async () => {
    mockFetch(live)
    renderPage('/portal/company?afdeling=trading')

    const panel = await screen.findByRole('region', { name: 'Trading (papier)' }, { timeout: 5000 })
    expect(within(panel).getByRole('note', { name: 'Papier' })).toHaveTextContent('Papier, geen echt geld, geen advies')
  })

  it('says so when a department does not load, keeps the list, and can try again', async () => {
    const routes: Route[] = [{ path: '/api/departments/ads', status: 500, body: {}, once: true }, ...live]
    mockFetch(routes)
    const user = userEvent.setup()
    renderPage()

    const hq = await explorer()
    expect(await within(hq).findByText(/kaart kon niet laden/i, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getAllByTestId(/^dept-/)).toHaveLength(9)

    await user.click(within(hq).getByRole('button', { name: 'Opnieuw proberen' }))
    expect(await within(hq).findByRole('button', { name: /advertising/i }, { timeout: 5000 })).toHaveTextContent('1 wacht op tool')
  })
})
