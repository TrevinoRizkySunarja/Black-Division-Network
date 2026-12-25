import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { StyleSheet } from 'react-native'
import { equityLines, geometry, STEP, WINDOW, windowOf } from '../src/screens/chart'
import { LabDetailScreen } from '../src/screens/LabDetailScreen'
import { evidence, signed, toMs } from '../src/screens/labMeta'
import { LabScreen } from '../src/screens/LabScreen'
import type { Candle, LabResult, LabTrade } from '../src/screens/types'
import { mockFetch, renderApp } from './helpers'

jest.mock('expo-router', () => {
  const React = require('react')
  return { router: { replace: jest.fn(), push: jest.fn() }, useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }
})

const VIEWER = { path: '/api/me', body: { id: 4, name: 'Kijker', role: 'viewer', abilities: [] } }
const DISCLAIMER = 'Papier, geen echt geld, geen advies'
const HOUR = 3600
const START = 1_766_000_000
const candles: Candle[] = Array.from({ length: 300 }, (_, i) => [START + i * HOUR, 100 + i, 103 + i, 98 + i, i % 2 ? 99 + i : 102 + i])
const trade = (from: number, to: number, net = 0.01): LabTrade => ({ side: 'long', in_ts: START + from * HOUR, in_price: 100 + from, out_ts: START + to * HOUR, out_price: 100 + to, net })

const result: LabResult = {
  id: 'ema_trend:BTC-EUR:1h:long', strategy: 'ema_trend', name: 'EMA-trend', rule: 'Koopt als het snelle gemiddelde boven het langzame komt.', pair: 'BTC/EUR',
  timeframe: '1h', side: 'long', from: '2026-01-02T00:00:00Z', to: '2026-12-20T00:00:00Z', params: { fast: 20, mult: 1.5 }, combinations: 24,
  net_return: 0.031, benchmark_return: 0.12, max_drawdown: 0.08, benchmark_drawdown: 0.3, trades: 41, win_rate: 0.39, profit_factor: 1.1, sharpe: 0.4,
  mean_trade: 0.0011, interval: [-0.004, 0.006], verdict: 'none', why: 'Het interval loopt door nul.',
  candles, trades_list: [trade(10, 15), trade(200, 210, -0.004), trade(290, 295)], equity: [[START, 1, 1], [START + HOUR, 1.01, 1.05], [START + 2 * HOUR, 1.031, 1.12]],
}
const lab = {
  made_at: '2026-12-24T06:00:00Z', disclaimer: DISCLAIMER,
  results: [
    { ...result, net_return: 0.9 },
    { ...result, id: 'weak', name: 'Donchian', timeframe: '1d', verdict: 'weak', why: 'Niet beter dan vasthouden.' },
    { ...result, id: 'strong', name: 'Momentum', side: 'long_short', verdict: 'strong_so_far', why: 'Houdt stand in beide helften.' },
  ],
}

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
  jest.clearAllMocks()
})

describe('chart geometry', () => {
  it('never draws more than 120 candles, newest first', () => {
    expect(windowOf(candles, 0)).toEqual(candles.slice(180))
    expect(windowOf(candles, 1)).toEqual(candles.slice(60, 180))
    expect(windowOf(candles, 2)).toEqual(candles.slice(0, 60))
    expect(windowOf([], 0)).toEqual([])
    expect(geometry(windowOf(candles, 0), [], 240)?.width).toBe(WINDOW * STEP)
  })

  it('puts every candle in one of two paths, inside the box', () => {
    const g = geometry(candles.slice(0, 10), [], 240)!
    expect(g.up.bodies.match(/M/g)).toHaveLength(5)
    expect(g.down.bodies.match(/M/g)).toHaveLength(5)
    expect(g.up.wicks.match(/M/g)).toHaveLength(10)
    expect(g.ticks[0]).toEqual({ price: 112, y: 22 })
    expect(g.ticks[2]).toEqual({ price: 98, y: 218 })
  })

  it('marks trades on their own candle and leaves out what is not in view', () => {
    const g = geometry(windowOf(candles, 0), [trade(10, 15), trade(170, 185), trade(290.5, 295)], 240)!
    expect(g.trades.map((t) => t.n)).toEqual([1, 2])
    expect(g.marks.map((m) => [m.n, m.kind, m.x])).toEqual([[1, 'out', 5 * STEP + STEP / 2], [2, 'in', 110 * STEP + STEP / 2], [2, 'out', 115 * STEP + STEP / 2]])
    expect(g.links.map((l) => l.n)).toEqual([2])
  })

  it('survives a flat market, one candle and no candles', () => {
    expect(JSON.stringify(geometry([[START, 5, 5, 5, 5]], [trade(0, 0)], 240))).not.toMatch(/NaN|null/)
    expect(geometry([], [], 240)).toBeNull()
    expect(equityLines([[START, 1, 1]], 100, 44)).toBeNull()
    expect(equityLines([[START, 1, 1], [START + 1, 1, 1]], 100, 44)?.strategy).not.toMatch(/NaN/)
  })

  it('reads seconds, milliseconds and ISO', () => {
    expect([toMs(START), toMs(START * 1000), toMs(new Date(START * 1000).toISOString())]).toEqual(Array(3).fill(START * 1000))
  })
})

describe('evidence in words', () => {
  const text = (over: Partial<LabResult> = {}) => evidence({ ...result, ...over }).map((e) => e.text).join(' ')

  it('signs a gain and a loss alike and never prints a signed zero', () => {
    expect([0.031, -0.004, 0, -0.00001, 0.12, 1.5, null].map((n) => signed(n))).toEqual(['+3,1%', '-0,4%', '0%', '0%', '+12%', '+150%', 'niet te berekenen'])
  })

  it('names chance when zero is inside the interval, and only then', () => {
    expect(text()).toContain('toeval is niet uitgesloten')
    expect(text({ interval: [0.001, 0.006] })).toContain('Nul ligt daar niet tussen.')
    expect(text({ interval: [-0.006, -0.001] })).toContain('Dat hele gebied is verlies.')
  })

  it('says that few trades prove nothing, and copes with missing figures', () => {
    expect(text({ trades: 12 })).toContain('Met minder dan 30 trades valt er niets te bewijzen.')
    expect(text({ trades: 12 })).not.toContain('90%-interval')
    expect(text()).not.toContain('Met minder dan 30')
    expect(text({ trades: 0, win_rate: null, profit_factor: null, sharpe: null, mean_trade: null, interval: null })).not.toMatch(/NaN|null|undefined/)
  })
})

describe('LabScreen', () => {
  it('puts the verdict first and the strongest evidence on top, not the highest return', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', body: lab }])
    await renderApp(<LabScreen />)
    expect(await screen.findByText('3 tests: 1 × tot nu toe sterk bewijs, 1 × zwak bewijs, 1 × geen bewijs.')).toBeTruthy()
    expect(screen.getAllByText(/^(Tot nu toe sterk|Zwak|Geen) bewijs$/).map((e) => e.props.children)).toEqual(['Tot nu toe sterk bewijs', 'Zwak bewijs', 'Geen bewijs'])
    expect(screen.getByText('long en short (gesimuleerd)')).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText(DISCLAIMER)).toBeTruthy()
  })

  it('gives no result the colour of success', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', body: lab }])
    await renderApp(<LabScreen />)
    const colour = (e: { props: Record<string, unknown> }) => StyleSheet.flatten(e.props.style as object) as { color?: string }
    for (const e of [await screen.findByText('Tot nu toe sterk bewijs'), ...screen.getAllByText(/^Na kosten \+/)]) expect(['#5CBF8E', '#A6CF6A']).not.toContain(colour(e).color)
  })

  it('filters on candle length and opens a test', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', body: lab }])
    await renderApp(<LabScreen />)
    await fireEvent.press(await screen.findByRole('radio', { name: '1 dag' }))
    expect(screen.queryByText('Houdt stand in beide helften.')).toBeNull()
    await fireEvent.press(screen.getByText('Niet beter dan vasthouden.'))
    expect(router.push).toHaveBeenCalledWith({ pathname: '/lab/[id]', params: { id: 'weak' } })
  })

  it('keeps the banner while empty or failing', async () => {
    mockFetch([VIEWER, { path: '/api/trading/lab', body: { made_at: null, disclaimer: DISCLAIMER, results: [] } }])
    const first = await renderApp(<LabScreen />)
    expect(await screen.findByText('Het lab heeft nog niets berekend.')).toBeTruthy()
    await first.unmount()
    mockFetch([VIEWER, { path: '/api/trading/lab', status: 500, body: {} }])
    await renderApp(<LabScreen />)
    expect(await screen.findByText(/kon het lab niet laden/i)).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
  })
})

describe('LabDetailScreen', () => {
  const path = `/api/trading/lab/${encodeURIComponent(result.id)}`

  it('shows verdict, chart, comparison and evidence', async () => {
    mockFetch([VIEWER, { path, body: result }])
    await renderApp(<LabDetailScreen id={result.id} />)
    expect((await screen.findByText('Geen bewijs')).props.accessibilityRole).toBe('header')
    expect(screen.getByText('Het interval loopt door nul.')).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    expect(screen.getByText('Instellingen: fast 20, mult 1,5')).toBeTruthy()
    expect(screen.getByLabelText('Strategie: +3,1%. Kopen en vasthouden: +12%.')).toBeTruthy()
    expect(screen.getByTestId('candle-scroll').props.horizontal).toBe(true)
    expect(screen.getByLabelText(/^Koersgrafiek BTC\/EUR: 120 candles van 1 uur.*2 trades in beeld$/)).toBeTruthy()
    expect(screen.getByText('1. Long, -0,40% na kosten')).toBeTruthy()
    expect(screen.getByText('Kan het toeval zijn?')).toBeTruthy()
  })

  it('goes back through older candles in parts of 120', async () => {
    mockFetch([VIEWER, { path, body: result }])
    await renderApp(<LabDetailScreen id={result.id} />)
    const older = async () => fireEvent.press(await screen.findByRole('button', { name: 'Eerder' }))
    expect((await screen.findByRole('button', { name: 'Later' })).props.accessibilityState.disabled).toBe(true)
    await older()
    expect(screen.getByText('Geen trades in dit stuk.')).toBeTruthy()
    await older()
    expect(screen.getByLabelText(/^Koersgrafiek BTC\/EUR: 60 candles/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Eerder' }).props.accessibilityState.disabled).toBe(true)
  })

  it('keeps the banner when the test is gone', async () => {
    const api = mockFetch([VIEWER])
    await renderApp(<LabDetailScreen id={result.id} />)
    expect(await screen.findByText('Deze test staat niet meer in het lab.')).toBeTruthy()
    expect(screen.getByText('PAPIER')).toBeTruthy()
    await waitFor(() => expect(api.callsTo(path)).toHaveLength(1))
  })
})
