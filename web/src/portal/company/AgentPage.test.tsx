import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { DIRECTOR, VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { AgentPage } from './AgentPage'
import { makerDetail, scalperDetail } from './fixtures'

const renderPage = (key: string) =>
  renderWithAuth(
    <MemoryRouter initialEntries={[`/portal/agents/${key}`]}>
      <Routes><Route path="/portal/agents/:key" element={<AgentPage />} /></Routes>
    </MemoryRouter>,
  )

describe('AgentPage', () => {
  it('agent page renders workflow markdown and events', async () => {
    mockFetch([VIEWER, { path: '/api/agents/trading.scalper', body: scalperDetail }])
    renderPage('trading.scalper')

    expect(await screen.findByRole('heading', { name: 'Scalper', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Scalper doet één ding.')).toBeInTheDocument()
    expect(screen.getByText('elke minuut')).toBeInTheDocument()
    expect(screen.getByText('draait')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /trading/i })).toHaveAttribute('href', '/portal/company/trading')

    const workflow = screen.getByRole('region', { name: 'Workflow' })
    expect(workflow).toHaveTextContent('Kleine bewegingen pakken op papier.')
    expect(screen.getByRole('heading', { name: 'Doel' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Grenzen' })).toBeInTheDocument()
    expect(screen.getByText('nooit echte orders; alleen papier')).toBeInTheDocument()

    const events = screen.getByRole('region', { name: 'Recente activiteit' })
    expect(events).toHaveTextContent('Long BTC/EUR geopend')
    expect(events).toHaveTextContent('trading.opened')
  })

  it('scalper cost note shown when present', async () => {
    mockFetch([VIEWER, { path: '/api/agents/trading.scalper', body: scalperDetail }])
    renderPage('trading.scalper')

    expect(await screen.findByRole('note', { name: 'Kostenbevinding' })).toHaveTextContent('kosten te hoog voor scalpen')
  })

  it('trading agent pages carry the paper disclaimer, other agents do not', async () => {
    mockFetch([VIEWER, { path: '/api/agents/trading.scalper', body: scalperDetail }])
    const first = renderPage('trading.scalper')
    expect(await screen.findByRole('note', { name: 'Papier' })).toHaveTextContent('Papier, geen echt geld, geen advies')
    first.unmount()

    mockFetch([VIEWER, { path: '/api/agents/ads.ads_maker', body: makerDetail }])
    renderPage('ads.ads_maker')
    await screen.findByRole('heading', { name: 'Maker', level: 1 })
    expect(screen.queryByRole('note', { name: 'Papier' })).not.toBeInTheDocument()
  })

  it('no cost note without a scalper_blocked event', async () => {
    mockFetch([VIEWER, { path: '/api/agents/ads.ads_maker', body: makerDetail }])
    renderPage('ads.ads_maker')

    await screen.findByRole('heading', { name: 'Maker', level: 1 })
    expect(screen.queryByText(/kosten te hoog voor scalpen/)).not.toBeInTheDocument()
    expect(screen.getByText('goedkeuring nodig')).toBeInTheDocument()
    expect(screen.getByText(/nog geen activiteit/i)).toBeInTheDocument()
  })

  it('shows whether the workflow was edited', async () => {
    mockFetch([VIEWER, { path: '/api/agents/ads.ads_maker', body: makerDetail }])
    const first = renderPage('ads.ads_maker')
    expect(await screen.findByTestId('workflow-edited')).toHaveTextContent(/aangepast/i)
    first.unmount()

    mockFetch([VIEWER, { path: '/api/agents/trading.scalper', body: scalperDetail }])
    renderPage('trading.scalper')
    expect(await screen.findByTestId('workflow-edited')).toHaveTextContent(/standaardtekst/i)
  })

  it('viewer cannot edit the workflow or switch the agent', async () => {
    mockFetch([VIEWER, { path: '/api/agents/ads.ads_maker', body: makerDetail }])
    renderPage('ads.ads_maker')

    await screen.findByRole('heading', { name: 'Maker', level: 1 })
    expect(screen.queryByRole('button', { name: /workflow bewerken/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('director edits the workflow (PATCH body {workflow})', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/agents/ads.ads_maker', body: makerDetail }, { method: 'PATCH', path: '/api/agents/ads.ads_maker', body: {} }])
    const user = userEvent.setup()
    renderPage('ads.ads_maker')

    await user.click(await screen.findByRole('button', { name: /workflow bewerken/i }))
    const box = screen.getByRole('textbox', { name: 'Workflow' })
    expect(box).toHaveAttribute('maxLength', '5000')
    await user.clear(box)
    await user.type(box, '## Doel{enter}Nieuwe tekst.')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))

    await waitFor(() => expect(api.callsTo('/api/agents/ads.ads_maker', 'PATCH')).toHaveLength(1))
    expect(api.callsTo('/api/agents/ads.ads_maker', 'PATCH')[0].body).toEqual({ workflow: '## Doel\nNieuwe tekst.' })
    expect(await screen.findByText('Nieuwe tekst.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Workflow' })).not.toBeInTheDocument()
  })

  it('director toggles the agent from its page', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/agents/ads.ads_maker', body: makerDetail }, { method: 'PATCH', path: '/api/agents/ads.ads_maker', body: {} }])
    const user = userEvent.setup()
    renderPage('ads.ads_maker')

    await user.click(await screen.findByRole('switch', { name: /maker/i }))
    await waitFor(() => expect(api.callsTo('/api/agents/ads.ads_maker', 'PATCH')[0]?.body).toEqual({ enabled: false }))
  })

  it('unknown agent shows not found', async () => {
    mockFetch([VIEWER, { path: '/api/agents/x.y', status: 404, body: { message: 'Not found' } }])
    renderPage('x.y')

    expect(await screen.findByRole('alert')).toHaveTextContent(/agent niet gevonden/i)
  })
})
