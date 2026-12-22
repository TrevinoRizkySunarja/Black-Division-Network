import { screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { PortalLayout } from '../PortalLayout'
import { CompanyPage } from './CompanyPage'
import { company } from './fixtures'

const renderPage = () => renderWithAuth(<MemoryRouter><CompanyPage /></MemoryRouter>)

describe('CompanyPage', () => {
  it('company map shows 8 tools, claude tile, 8 departments and knowledge counts', async () => {
    mockFetch([VIEWER, { path: '/api/company', body: company }])
    renderPage()

    const tools = await screen.findAllByTestId(/^tool-/)
    expect(tools).toHaveLength(8)
    expect(within(screen.getByTestId('tool-calls')).getByText('gekoppeld')).toBeInTheDocument()
    expect(within(screen.getByTestId('tool-inbox')).getByText('eigen bouw')).toBeInTheDocument()
    expect(within(screen.getByTestId('tool-calendar')).getByText('niet gekoppeld')).toBeInTheDocument()

    const claude = screen.getByTestId('claude-tile')
    expect(within(claude).getByText('Claude')).toBeInTheDocument()
    expect(within(claude).getByTestId('claude-total')).toHaveTextContent('41')
    expect(within(claude).getByTestId('claude-enabled')).toHaveTextContent('40')
    expect(within(claude).getByTestId('claude-running')).toHaveTextContent('10')

    const departments = screen.getAllByTestId(/^dept-/)
    expect(departments).toHaveLength(8)
    const klant = screen.getByTestId('dept-customer')
    expect(within(klant).getByRole('link', { name: /klant/i })).toHaveAttribute('href', '/portal/company/customer')
    expect(within(klant).getByText('3 draait')).toBeInTheDocument()
    expect(within(klant).getByText('2 workflow klaar')).toBeInTheDocument()
    expect(within(klant).getByText('2 wachten op akkoord')).toBeInTheDocument()
    expect(within(screen.getByTestId('dept-intelligence')).getByText('3 wacht op tool')).toBeInTheDocument()
    expect(within(screen.getByTestId('dept-sales')).queryByText(/wachten op akkoord/)).not.toBeInTheDocument()

    expect(within(screen.getByTestId('kb-faq')).getByText('12')).toBeInTheDocument()
    expect(within(screen.getByTestId('kb-faq')).getByText('FAQ')).toBeInTheDocument()
    expect(within(screen.getByTestId('kb-contract')).getByText('0')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^kb-/)).toHaveLength(6)
  })

  it('shows an error state when the map does not load', async () => {
    mockFetch([VIEWER, { path: '/api/company', status: 500, body: { message: 'boom' } }])
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(/laden lukte niet/i)
  })

  it('nav shows Bedrijf and Trading for every role', async () => {
    mockFetch([VIEWER])
    renderWithAuth(
      <MemoryRouter initialEntries={['/portal/hub']}>
        <Routes><Route path="/portal" element={<PortalLayout />}><Route path="hub" element={<p>hub</p>} /></Route></Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('link', { name: 'Bedrijf' })).toHaveAttribute('href', '/portal/company')
    expect(screen.getByRole('link', { name: 'Trading' })).toHaveAttribute('href', '/portal/trading')
  })
})
