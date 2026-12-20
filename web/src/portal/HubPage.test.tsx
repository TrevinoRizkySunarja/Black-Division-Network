import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWNER, renderWithAuth } from '../test/auth'
import { mockFetch } from '../test/fetch'
import { HubPage } from './HubPage'

const daily = Array.from({ length: 14 }, (_, i) => ({
  date: `2026-12-${String(7 + i).padStart(2, '0')}`,
  chats: i, answered: i, handed_off: i % 3, contact_forms: i % 2,
}))
const stats = {
  generated_at: '2026-12-20T09:00:00+00:00',
  today: { chats: 12, answered: 8, handed_off: 4, contact_forms: 2, pending_actions: 3, pending_older_than_24h: 1 },
  rates: { auto_answer: 0.67, approved_within_1h: null, handoffs_resolved: 0.75 },
  daily,
  actions: {
    pending: [{ id: 5, type: 'chat_handoff', reason: 'refund', created_at: '2026-12-20T08:00:00Z', decided_at: null }],
    done: [{ id: 4, type: 'kb_suggestion', reason: 'asked 3 times', created_at: '2026-12-19T08:00:00Z', decided_at: '2026-12-19T08:30:00Z' }],
    rejected: [{ id: 3, type: 'email_reply', reason: null, created_at: '2026-12-18T08:00:00Z', decided_at: '2026-12-18T09:00:00Z' }],
  },
  top_unanswered: [{ question: 'Werken jullie ook in het weekend?', count: 3 }],
}

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}

beforeEach(() => setVisibility('visible'))
afterEach(() => {
  vi.useRealTimers()
  setVisibility('visible')
})

describe('HubPage', () => {
  it('renders the KPI tiles with numbers from the contract', async () => {
    mockFetch([OWNER, { path: '/api/stats', body: stats }])
    renderWithAuth(<HubPage />)

    const chats = await screen.findByTestId('kpi-chats')
    expect(within(chats).getByText('12')).toBeInTheDocument()
    expect(within(screen.getByTestId('kpi-answered')).getByText('8')).toBeInTheDocument()
    expect(within(screen.getByTestId('kpi-handed_off')).getByText('4')).toBeInTheDocument()
    expect(within(screen.getByTestId('kpi-contact_forms')).getByText('2')).toBeInTheDocument()
    const pending = screen.getByTestId('kpi-pending_actions')
    expect(within(pending).getByText('3')).toBeInTheDocument()
    expect(within(pending).getByText(/1 ouder dan 24 uur/i)).toBeInTheDocument()
  })

  it('shows rings as percentages and a dash for null', async () => {
    mockFetch([OWNER, { path: '/api/stats', body: stats }])
    renderWithAuth(<HubPage />)

    expect(await screen.findByRole('img', { name: /automatisch beantwoord: 67%/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /binnen 1 uur goedgekeurd: geen data/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /afgehandelde overdrachten: 75%/i })).toBeInTheDocument()
    expect(screen.getByText('67%')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('draws 14 columns with an accessible label', async () => {
    mockFetch([OWNER, { path: '/api/stats', body: stats }])
    renderWithAuth(<HubPage />)

    const chart = await screen.findByRole('img', { name: /afgelopen 14 dagen/i })
    expect(chart.querySelectorAll('[data-testid="day-column"]')).toHaveLength(14)
    expect(screen.getByRole('table', { name: /gesprekken per dag/i })).toBeInTheDocument()
  })

  it('shows kanban columns with cards and the top questions', async () => {
    mockFetch([OWNER, { path: '/api/stats', body: stats }])
    renderWithAuth(<HubPage />)

    const wacht = await screen.findByRole('region', { name: 'Wacht' })
    expect(within(wacht).getByText(/chat overgedragen/i)).toBeInTheDocument()
    expect(within(wacht).getByText('terugbetaling')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Gedaan' })).getByText(/nieuwe faq voorgesteld/i)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Afgewezen' })).getByText(/e-mailantwoord/i)).toBeInTheDocument()

    expect(screen.getByText('Top onbeantwoorde vragen')).toBeInTheDocument()
    expect(screen.getByText('Werken jullie ook in het weekend?')).toBeInTheDocument()
    expect(screen.getByText('3×')).toBeInTheDocument()
  })

  it('shows an error state', async () => {
    mockFetch([OWNER, { path: '/api/stats', status: 500, body: { message: 'boom' } }])
    renderWithAuth(<HubPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/laden lukte niet/i)
  })

  it('shows an empty state for kanban and questions', async () => {
    mockFetch([OWNER, { path: '/api/stats', body: { ...stats, actions: { pending: [], done: [], rejected: [] }, top_unanswered: [] } }])
    renderWithAuth(<HubPage />)

    expect(await screen.findByText(/geen onbeantwoorde vragen/i)).toBeInTheDocument()
    expect(screen.getAllByText(/niets/i).length).toBeGreaterThanOrEqual(3)
  })

  it('polls every 30 s while visible, not while hidden, and stops on unmount', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([OWNER, { path: '/api/stats', body: stats }])
    const { unmount } = renderWithAuth(<HubPage />)
    await screen.findByTestId('kpi-chats')
    expect(api.callsTo('/api/stats')).toHaveLength(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(api.callsTo('/api/stats')).toHaveLength(2)

    setVisibility('hidden')
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(api.callsTo('/api/stats')).toHaveLength(2)

    setVisibility('visible')
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(api.callsTo('/api/stats')).toHaveLength(3)

    unmount()
    await act(async () => { await vi.advanceTimersByTimeAsync(90_000) })
    expect(api.callsTo('/api/stats')).toHaveLength(3)
  })
})
