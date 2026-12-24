import { act, screen, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { setTradingRefresh, TradingScreen } from '../src/screens/TradingScreen'
import { mockFetch, renderApp } from './helpers'

let mockSetFocus: (focused: boolean) => void = () => undefined

// Like expo-router: the effect runs on focus, and its clean-up on blur and on unmount.
jest.mock('expo-router', () => {
  const React = require('react')
  return {
    router: { replace: jest.fn(), push: jest.fn() },
    useFocusEffect: (cb: () => void) => {
      const [focused, setFocused] = React.useState(true)
      mockSetFocus = setFocused
      React.useEffect(() => (focused ? cb() : undefined), [cb, focused])
    },
  }
})

const trading = {
  account: { currency: 'EUR', starting_equity: '10000.00', cash: '10000.00', equity: '10000.00', pnl_today: '0.00', pnl_total: '0.00', halted_until: null },
  positions_open: [], positions_closed: [], equity_curve: [], news: null, risk: null, agents: [], disclaimer: '',
}
const routes = [{ path: '/api/me', body: { id: 4, name: 'Kijker', role: 'viewer', abilities: [] } }, { path: '/api/trading', body: trading }]

// Real timers with a short interval: fake timers deadlock with the async render of the testing library.
const FAST = 40
const wait = (ms: number) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))))

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
})
afterEach(() => {
  setTradingRefresh(30_000)
  jest.restoreAllMocks()
})

describe('TradingScreen polling', () => {
  it('refreshes every 30 seconds by default', async () => {
    const interval = jest.spyOn(global, 'setInterval')
    mockFetch(routes)
    await renderApp(<TradingScreen />)
    await screen.findByLabelText('Equity: € 10.000,00')
    expect(interval.mock.calls.filter(([, ms]) => ms === 30_000)).toHaveLength(1)
  })

  it('keeps refreshing with focus, stops on blur and starts again with focus', async () => {
    setTradingRefresh(FAST)
    const api = mockFetch(routes)
    const count = () => api.callsTo('/api/trading').length
    await renderApp(<TradingScreen />)
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(3))

    await act(async () => mockSetFocus(false))
    await wait(FAST) // a request that had already started may still land
    const atBlur = count()
    await wait(FAST * 5)
    expect(count()).toBe(atBlur)

    await act(async () => mockSetFocus(true))
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(atBlur + 2))
  })

  it('stops when the screen is gone', async () => {
    setTradingRefresh(FAST)
    const api = mockFetch(routes)
    const count = () => api.callsTo('/api/trading').length
    const view = await renderApp(<TradingScreen />)
    await waitFor(() => expect(count()).toBeGreaterThanOrEqual(2))

    await view.unmount()
    await wait(FAST)
    const atUnmount = count()
    await wait(FAST * 5)
    expect(count()).toBe(atUnmount)
  })
})
