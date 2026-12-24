import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { TradingScreen } from '../src/screens/TradingScreen'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})

const DIRECTOR = { path: '/api/me', body: { id: 1, name: 'Dirk', role: 'director', abilities: ['manage-agents'] } }
const VIEWER = { path: '/api/me', body: { id: 4, name: 'Kijker', role: 'viewer', abilities: [] } }
const DISCLAIMER = 'Papier, geen echt geld, geen advies'

// Shape follows GET /api/trading in the plan's JSON contract.
const trading = {
  account: { currency: 'EUR', starting_equity: '10000.00', cash: '9990.50', equity: '10123.45', pnl_today: '23.45', pnl_total: '-12.30', halted_until: null },
  positions_open: [
    {
      id: 1, pair: 'BTC/EUR', side: 'long', agent: 'entry', size: '0.05000000', entry_price: '61000.00000000', stop_price: '60100.00000000',
      target_price: null, mark_price: '61500.00000000', unrealised_pnl: '25.00', fees: '7.6250',
      open_reason: 'EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR', opened_at: '2026-12-22T09:00:00Z',
    },
    {
      id: 2, pair: 'ETH/EUR', side: 'short', agent: 'hedge', size: '1.00000000', entry_price: '3000.00000000', stop_price: '3060.00000000',
      target_price: null, mark_price: '2990.00000000', unrealised_pnl: '10.00', fees: '7.5000',
      open_reason: 'Netto blootstelling 34%, hedge terug naar 15%', opened_at: '2026-12-22T09:05:00Z',
    },
  ],
  positions_closed: [
    {
      id: 3, pair: 'BTC/EUR', side: 'long', agent: 'scalper', size: '0.01000000', entry_price: '60000.00000000', stop_price: '59900.00000000',
      target_price: '60200.00000000', exit_price: '59900.00000000', pnl: '-4.00', fees: '3.0000',
      open_reason: 'Close onder de onderste Bollinger-band', close_reason: 'Stop geraakt', opened_at: '2026-12-22T08:00:00Z', closed_at: '2026-12-22T08:10:00Z',
    },
  ],
  equity_curve: [
    { at: '2026-12-21T09:00:00Z', equity: '10000.00' },
    { at: '2026-12-22T08:00:00Z', equity: '10050.00' },
    { at: '2026-12-22T09:00:00Z', equity: '10123.45' },
  ],
  news: { state: 'quiet', since: '2026-12-22T08:00:00Z', headlines: [{ title: 'Bitcoin stabiel rond 61k', url: 'https://example.test/1', at: '2026-12-22T08:30:00Z' }] },
  risk: { daily_loss_used: 0.012, daily_loss_limit: 0.03, exposure: 0.21, exposure_cap: 0.5 },
  agents: [
    { key: 'trading.entry', name: 'Entry', enabled: true },
    { key: 'trading.scalper', name: 'Scalper', enabled: false },
    { key: 'trading.hedge', name: 'Hedge', enabled: true },
  ],
  disclaimer: DISCLAIMER,
}

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})

describe('TradingScreen', () => {
  it('trading screen shows PAPIER banner, equity, open positions', async () => {
    const api = mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByLabelText('Equity: € 10.123,45')).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText(DISCLAIMER)).toBeTruthy()
    expect(screen.getByLabelText('Cash: € 9.990,50')).toBeTruthy()
    expect(screen.getByLabelText('Resultaat vandaag: € 23,45')).toBeTruthy()
    expect(screen.getByLabelText('Resultaat sinds reset: € -12,30')).toBeTruthy()
    // Open positions: pair, side, agent, prices, unrealised P&L and the written reason.
    expect(screen.getByText('BTC/EUR · long · Entry')).toBeTruthy()
    expect(screen.getByText('ETH/EUR · short (gesimuleerd) · Hedge')).toBeTruthy()
    expect(screen.getByText('Grootte 0,05 · instap € 61.000,00 · stop € 60.100,00 · koers € 61.500,00')).toBeTruthy()
    expect(screen.getByText('EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR')).toBeTruthy()
    expect(screen.getByLabelText('Ongerealiseerd: € 25,00')).toBeTruthy()
    expect(screen.getByLabelText('Equity-curve: € 10.000,00 naar € 10.123,45')).toBeTruthy()
    expect(api.callsTo('/api/trading')[0].headers.Authorization).toBe('Bearer 1|abc')
  })

  it('trading screen shows Risk meter percentages', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText('Dagverlies 1,2% van 3%')).toBeTruthy()
    expect(screen.getByText('Blootstelling 21% van 50%')).toBeTruthy()
  })

  it('a day in profit reads as 0% daily loss, never as a negative loss', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, risk: { ...trading.risk, daily_loss_used: -0.005 } } }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText('Dagverlies 0% van 3%')).toBeTruthy()
    expect(screen.queryByText(/Dagverlies -/)).toBeNull()
  })

  it('without a current price it says since when, and marks what depends on it', async () => {
    const at = new Date()
    at.setHours(9, 7, 0, 0)
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, marks_at: at.toISOString(), marks_stale: true } }])
    await renderApp(<TradingScreen />)

    const notice = await screen.findByText('Geen actuele koers sinds 09:07')
    expect(notice.props.accessibilityLiveRegion).toBe('polite')
    expect(screen.getByLabelText('Equity (niet actueel): € 10.123,45')).toBeTruthy()
    expect(screen.getByLabelText('Resultaat vandaag (niet actueel): € 23,45')).toBeTruthy()
    expect(screen.getByLabelText('Resultaat sinds reset (niet actueel): € -12,30')).toBeTruthy()
    // Cash does not depend on a price.
    expect(screen.getByLabelText('Cash: € 9.990,50')).toBeTruthy()
    // The API falls back to the entry price, so neither that price nor the result on it may look live.
    expect(screen.queryByText(/koers €/)).toBeNull()
    expect(screen.getByText('Grootte 0,05 · instap € 61.000,00 · stop € 60.100,00')).toBeTruthy()
    expect(screen.queryByLabelText(/^Ongerealiseerd: €/)).toBeNull()
    expect(screen.getAllByLabelText('Ongerealiseerd: niet actueel')).toHaveLength(2)
  })

  it('names the day too when the last price is not from today, and no time when there never was one', async () => {
    const old = new Date(Date.now() - 3 * 24 * 3_600_000)
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, marks_at: old.toISOString(), marks_stale: true } }])
    const first = await renderApp(<TradingScreen />)
    expect(await screen.findByText(/^Geen actuele koers sinds \d\d-\d\d \d\d:\d\d$/)).toBeTruthy()
    await first.unmount()

    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, marks_at: null, marks_stale: true } }])
    await renderApp(<TradingScreen />)
    expect(await screen.findByText('Geen actuele koers')).toBeTruthy()
  })

  it.each([['fresh', { marks_at: '2026-12-22T09:00:00Z', marks_stale: false }], ['older server', {}]])('shows live figures as usual (%s)', async (_name, marks) => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, ...marks } }])
    await renderApp(<TradingScreen />)
    expect(await screen.findByLabelText('Equity: € 10.123,45')).toBeTruthy()
    expect(screen.queryByText(/geen actuele koers/i)).toBeNull()
    expect(screen.getByLabelText('Ongerealiseerd: € 25,00')).toBeTruthy()
  })

  it('shows the trade log with both reasons and the result after fees', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText('BTC/EUR · long · Scalper')).toBeTruthy()
    expect(screen.getByText('Instap € 60.000,00 → uit € 59.900,00 · kosten € 3,00')).toBeTruthy()
    expect(screen.getByText('Open: Close onder de onderste Bollinger-band')).toBeTruthy()
    expect(screen.getByText('Dicht: Stop geraakt')).toBeTruthy()
    expect(screen.getByLabelText('Resultaat na kosten: € -4,00')).toBeTruthy()
  })

  it('shows the news state with the last headlines', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, news: { ...trading.news, state: 'loud' } } }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText(/^Luid sinds/)).toBeTruthy()
    expect(screen.getByText('Geen nieuwe entries zolang het nieuws luid is.')).toBeTruthy()
    expect(screen.getByText('Bitcoin stabiel rond 61k')).toBeTruthy()
  })

  it('without a snapshot, news and risk say there is no data yet', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, news: null, risk: null, positions_open: [], positions_closed: [], equity_curve: [] } }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText(/nog geen risicogegevens/i)).toBeTruthy()
    expect(screen.getByText(/nog geen nieuwsstatus/i)).toBeTruthy()
    expect(screen.getByText(/geen open posities/i)).toBeTruthy()
    expect(screen.getByText(/nog geen gesloten trades/i)).toBeTruthy()
    expect(screen.getByText(DISCLAIMER)).toBeTruthy()
  })

  it('a halted desk says so', async () => {
    const inAnHour = new Date(Date.now() + 3_600_000).toISOString()
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, account: { ...trading.account, halted_until: inAnHour } } }])
    await renderApp(<TradingScreen />)
    expect(await screen.findByText(/Risk heeft nieuwe trades gestopt tot/)).toBeTruthy()
  })

  it('a halt that has ended is not shown', async () => {
    const anHourAgo = new Date(Date.now() - 3_600_000).toISOString()
    mockFetch([VIEWER, { path: '/api/trading', body: { ...trading, account: { ...trading.account, halted_until: anHourAgo } } }])
    await renderApp(<TradingScreen />)
    expect(await screen.findByLabelText('Equity: € 10.123,45')).toBeTruthy()
    expect(screen.queryByText(/Risk heeft nieuwe trades gestopt/)).toBeNull()
  })

  it('keeps the PAPIER banner and disclaimer when loading fails', async () => {
    mockFetch([VIEWER, { path: '/api/trading', status: 500, body: {} }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByText(/kon de trading desk niet laden/i)).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText(DISCLAIMER)).toBeTruthy()
  })

  it('lists the agents on or off; only manage-agents gets the link to switch them', async () => {
    const api = mockFetch([DIRECTOR, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByLabelText('Scalper: uit')).toBeTruthy()
    expect(screen.getByLabelText('Entry: aan')).toBeTruthy()
    await waitFor(() => expect(api.callsTo('/api/me')).toHaveLength(1))
    await fireEvent.press(await screen.findByRole('button', { name: 'Agents beheren' }))
    expect(router.push).toHaveBeenCalledWith('/company/trading')
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
  })

  it('opens the strategy lab, also for a viewer', async () => {
    mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Strategielab' }))
    expect(router.push).toHaveBeenCalledWith('/lab')
  })

  it('viewers get no link to switch agents', async () => {
    const api = mockFetch([VIEWER, { path: '/api/trading', body: trading }])
    await renderApp(<TradingScreen />)

    expect(await screen.findByLabelText('Scalper: uit')).toBeTruthy()
    await waitFor(() => expect(api.callsTo('/api/me')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Agents beheren' })).toBeNull()
  })
})
