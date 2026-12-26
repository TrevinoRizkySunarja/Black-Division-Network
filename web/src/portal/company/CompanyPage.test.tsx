import { screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { PortalLayout } from '../PortalLayout'
import { CompanyPage } from './CompanyPage'
import { page, run, running } from '../runs/fixtures'
import { company } from './fixtures'

const renderPage = () => renderWithAuth(<MemoryRouter><CompanyPage /></MemoryRouter>)

describe('CompanyPage', () => {
  it('company map shows 8 tools, claude tile, 9 departments and knowledge counts', async () => {
    mockFetch([VIEWER, { path: '/api/company', body: company }])
    renderPage()

    const tools = await screen.findAllByTestId(/^tool-/)
    expect(tools).toHaveLength(8)
    expect(within(screen.getByTestId('tool-calls')).getByText('gekoppeld')).toBeInTheDocument()
    expect(within(screen.getByTestId('tool-inbox')).getByText('eigen bouw')).toBeInTheDocument()
    expect(within(screen.getByTestId('tool-calendar')).getByText('niet gekoppeld')).toBeInTheDocument()

    const claude = screen.getByTestId('claude-tile')
    expect(within(claude).getByText('Claude')).toBeInTheDocument()
    expect(within(claude).getByTestId('claude-total')).toHaveTextContent('52')
    expect(within(claude).getByTestId('claude-enabled')).toHaveTextContent('51')
    expect(within(claude).getByTestId('claude-running')).toHaveTextContent('10')

    const departments = screen.getAllByTestId(/^dept-/)
    expect(departments).toHaveLength(9)
    const chats = screen.getByTestId('dept-chatbots')
    expect(within(chats).getByRole('link', { name: 'AI-chatbots' })).toHaveAttribute('href', '/portal/company/chatbots')
    expect(within(chats).getByText('3 draait')).toBeInTheDocument()
    expect(within(chats).getByText('2 workflow klaar')).toBeInTheDocument()
    expect(within(chats).getByText('2 wachten op akkoord')).toBeInTheDocument()
    expect(within(screen.getByTestId('dept-growth')).getByText('1 wacht op tool')).toBeInTheDocument()
    expect(within(screen.getByTestId('dept-ads')).queryByText(/wachten op akkoord/)).not.toBeInTheDocument()

    expect(within(screen.getByTestId('kb-faq')).getByText('12')).toBeInTheDocument()
    expect(within(screen.getByTestId('kb-faq')).getByText('FAQ')).toBeInTheDocument()
    expect(within(screen.getByTestId('kb-contract')).getByText('0')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^kb-/)).toHaveLength(6)
  })

  it('shows the colour, whether it is for sale, and the assignments that are running', async () => {
    mockFetch([VIEWER, { path: '/api/company', body: company }, { path: '/api/team-runs', body: page([running, { ...running, uuid: 'b' }, run({ uuid: 'c', department: 'books' })]) }])
    renderPage()

    const ads = await screen.findByTestId('dept-ads')
    expect(ads.style.getPropertyValue('--w')).toBe('#FF4D6D')
    expect(within(ads).getByText('te koop')).toBeInTheDocument()
    expect(await within(ads).findByText('2 opdrachten lopen')).toBeInTheDocument()
    expect(within(screen.getByTestId('dept-books')).queryByText(/loopt|lopen/)).not.toBeInTheDocument()
    expect(within(screen.getByTestId('dept-books')).getByRole('link', { name: '1 resultaat wacht op een keuze' })).toHaveAttribute('href', '/portal/company/books/runs')
    expect(within(screen.getByTestId('dept-trading')).getByText('eigen lab, niet te koop')).toBeInTheDocument()
  })

  it('shows an error state when the map does not load', async () => {
    mockFetch([VIEWER, { path: '/api/company', status: 500, body: { message: 'boom' } }])
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(/laden lukte niet/i)
  })

  it('shows a locked department with its name only, and leads to the page that says who can open it', async () => {
    const locked = { key: 'ads', name: 'Advertising', accent: '#FF4D6D', for_sale: true, access: null }
    mockFetch([VIEWER, { path: '/api/company', body: { ...company, departments: company.departments.map((d) => (d.key === 'ads' ? locked : d)) } }])
    renderPage()
    const ads = await screen.findByTestId('dept-ads')
    expect(within(ads).getByText('op slot')).toBeInTheDocument()
    expect(within(ads).getByText(/eigenaar of de directie/)).toBeInTheDocument()
    expect(within(ads).getByRole('link', { name: 'Advertising' })).toHaveAttribute('href', '/portal/company/ads')
  })

  it('nav shows Bedrijf for every role', async () => {
    mockFetch([VIEWER])
    renderWithAuth(
      <MemoryRouter initialEntries={['/portal/hub']}>
        <Routes><Route path="/portal" element={<PortalLayout />}><Route path="hub" element={<p>hub</p>} /></Route></Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('link', { name: 'Bedrijf' })).toHaveAttribute('href', '/portal/company')
  })
})
