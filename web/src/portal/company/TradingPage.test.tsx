import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DIRECTOR, MANAGER, OWNER, VIEWER, renderWithAuth } from '../../test/auth'
import { mockFetch } from '../../test/fetch'
import { trading } from './fixtures'
import { TradingPage } from './TradingPage'

const renderPage = () => renderWithAuth(<MemoryRouter><TradingPage /></MemoryRouter>)
const DISCLAIMER = 'Papier, geen echt geld, geen advies'

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}
beforeEach(() => setVisibility('visible'))
afterEach(() => {
  vi.useRealTimers()
  setVisibility('visible')
})

describe('TradingPage', () => {
  it('trading page always shows the PAPIER banner and disclaimer', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    const first = renderPage()
    // Before the data arrives the banner is already there.
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent('PAPIER')
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent(DISCLAIMER)
    await screen.findByTestId('tile-equity')
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent(DISCLAIMER)
    first.unmount()

    mockFetch([VIEWER, { path: '/api/trading', status: 500, body: { message: 'boom' } }])
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/laden lukte niet/i)
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent('PAPIER')
    expect(screen.getByRole('note', { name: 'Papier' })).toHaveTextContent(DISCLAIMER)
  })

  it('warns when there is no current price and shows no result as if it were current', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, marks_stale: true, marks_at: '2026-12-22T08:00:00Z' } }])
    renderPage()
    expect(await screen.findByText(/geen actuele koers sinds/i)).toHaveTextContent('09:00')
    expect(screen.getByTestId('tile-equity')).toHaveTextContent('niet actueel')
    expect(screen.getByTestId('tile-pnl_today')).toHaveTextContent('niet actueel')
    expect(screen.getAllByText('niet actueel').length).toBeGreaterThanOrEqual(trading.positions_open.length)
  })

  it('shows no price warning with current prices or an older server', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()
    await screen.findByTestId('tile-equity')
    expect(screen.queryByText(/geen actuele koers/i)).toBeNull()
    expect(screen.queryByText(/niet actueel/i)).toBeNull()
  })

  it('shows no daily loss on a day with a gain', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, risk: { ...trading.risk!, daily_loss_used: -0.005 } } }])
    renderPage()
    expect(await screen.findByTestId('risk-loss')).toHaveTextContent(/^0% van 3%$/)
    expect(screen.getByRole('meter', { name: 'Dagverlies' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('shows equity and P&L tiles in nl-NL euros', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()

    expect(await screen.findByTestId('tile-equity')).toHaveTextContent('€ 10.123,45')
    expect(screen.getByTestId('tile-cash')).toHaveTextContent('€ 9.950,25')
    expect(screen.getByTestId('tile-pnl_today')).toHaveTextContent('€ -12,30')
    expect(screen.getByTestId('tile-pnl_total')).toHaveTextContent('€ +123,45')
    expect(screen.getByTestId('tile-equity')).toHaveTextContent('start € 10.000,00')
  })

  it('trading shows open positions with agent and reason', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()

    const table = await screen.findByRole('table', { name: 'Open posities' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('BTC/EUR')
    expect(rows[0]).toHaveTextContent('long')
    expect(rows[0]).toHaveTextContent('Entry')
    expect(rows[0]).toHaveTextContent('€ 84.000,00')
    expect(rows[0]).toHaveTextContent('€ 83.500,00')
    expect(rows[0]).toHaveTextContent('0,01234567')
    expect(rows[0]).toHaveTextContent('€ +3,09')
    expect(rows[0]).toHaveTextContent('EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR')
    expect(rows[1]).toHaveTextContent('short (gesimuleerd)')
    expect(rows[1]).toHaveTextContent('Hedge')
    expect(rows[1]).toHaveTextContent('€ -5,00')
  })

  it('shows the trade log with reasons and an empty state for positions', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, positions_open: [] } }])
    renderPage()

    const log = await screen.findByRole('table', { name: 'Tradelog' })
    const rows = within(log).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('Exit')
    expect(rows[0]).toHaveTextContent('€ 84.000,00')
    expect(rows[0]).toHaveTextContent('€ +5,84')
    expect(rows[0]).toHaveTextContent('Momentum stokt na +0,6R')
    expect(rows[0]).toHaveTextContent('EMA20 kruist boven EMA50, RSI 61')
    expect(screen.getByText(/geen open posities/i)).toBeInTheDocument()
  })

  it('shows the news state with safe headline links and the Risk meter', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()

    const news = await screen.findByRole('region', { name: 'Nieuws' })
    expect(within(news).getByText('luid')).toBeInTheDocument()
    const link = within(news).getByRole('link', { name: /exchange halts withdrawals/i })
    expect(link).toHaveAttribute('href', 'https://example.test/a')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(news).getByText('Bad link')).toBeInTheDocument()
    expect(within(news).queryByRole('link', { name: 'Bad link' })).not.toBeInTheDocument()

    const loss = screen.getByRole('meter', { name: /dagverlies/i })
    expect(loss).toHaveAttribute('aria-valuenow', '0.012')
    expect(loss).toHaveAttribute('aria-valuemax', '0.03')
    expect(screen.getByTestId('risk-loss')).toHaveTextContent('1,2% van 3%')
    expect(screen.getByRole('meter', { name: /blootstelling/i })).toHaveAttribute('aria-valuenow', '0.21')
    expect(screen.getByTestId('risk-exposure')).toHaveTextContent('21% van 50%')
  })

  it('shows fallbacks without a snapshot and the halted state', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, news: null, risk: null, equity_curve: [], account: { ...trading.account, halted_until: '2026-12-23T00:00:00+01:00' } } }])
    renderPage()

    expect(await screen.findByText(/nog geen nieuwsstatus/i)).toBeInTheDocument()
    expect(screen.getByText(/nog geen risicodata/i)).toBeInTheDocument()
    expect(screen.getByText(/nog geen equity-punten/i)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/nieuwe posities gestopt tot/i)
  })

  it('draws the equity curve', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()

    expect(await screen.findByRole('img', { name: /equity/i })).toBeInTheDocument()
  })

  it('reset asks for confirmation before POST', async () => {
    const api = mockFetch([OWNER, { path: '/api/trading', body: trading }, { method: 'POST', path: '/api/trading/reset', body: {} }])
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /papierrekening resetten/i }))
    expect(api.callsTo('/api/trading/reset', 'POST')).toHaveLength(0)
    const dialog = screen.getByRole('alertdialog', { name: /resetten/i })
    expect(dialog).toHaveTextContent('€ 10.000,00')

    await user.click(within(dialog).getByRole('button', { name: 'Annuleer' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(api.callsTo('/api/trading/reset', 'POST')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /papierrekening resetten/i }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ja, resetten' }))

    await waitFor(() => expect(api.callsTo('/api/trading/reset', 'POST')).toHaveLength(1))
    await waitFor(() => expect(api.callsTo('/api/trading')).toHaveLength(2))
    expect(await screen.findByText(/papierrekening is gereset/i)).toBeInTheDocument()
  })

  it('shows a rate-limit message when reset is refused with 429', async () => {
    mockFetch([OWNER, { path: '/api/trading', body: trading }, { method: 'POST', path: '/api/trading/reset', status: 429, body: {} }])
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: /papierrekening resetten/i }))
    await user.click(screen.getByRole('button', { name: 'Ja, resetten' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/te vaak gereset/i)
  })

  it('leads to the strategy lab', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    renderPage()
    expect(await screen.findByRole('link', { name: 'Strategielab' })).toHaveAttribute('href', '/portal/trading/lab')
  })

  it('switches and reset are hidden without manage-agents', async () => {
    mockFetch([MANAGER, { path: '/api/trading', body: trading }])
    renderPage()

    await screen.findByTestId('tile-equity')
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /resetten/i })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Agents' })).getAllByText('aan')).toHaveLength(6)
  })

  it('director toggles a trading agent; Risk and News are locked', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/trading', body: trading }, { method: 'PATCH', path: '/api/agents/trading.scalper', body: {} }])
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('switch', { name: /risk/i })).toBeDisabled()
    expect(screen.getByRole('switch', { name: /news/i })).toBeDisabled()
    expect(screen.getAllByText('vergrendeld: veiligheid')).toHaveLength(2)

    await user.click(screen.getByRole('switch', { name: /scalper/i }))
    await waitFor(() => expect(api.callsTo('/api/agents/trading.scalper', 'PATCH')[0]?.body).toEqual({ enabled: false }))
    await waitFor(() => expect(screen.getByRole('switch', { name: /scalper/i })).toHaveAttribute('aria-checked', 'false'))
  })

  it('refreshes every 30 s while visible, not while hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const api = mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    const { unmount } = renderPage()
    await screen.findByTestId('tile-equity')
    expect(api.callsTo('/api/trading')).toHaveLength(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(api.callsTo('/api/trading')).toHaveLength(2)

    setVisibility('hidden')
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(api.callsTo('/api/trading')).toHaveLength(2)

    unmount()
    setVisibility('visible')
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(api.callsTo('/api/trading')).toHaveLength(2)
  })
})
