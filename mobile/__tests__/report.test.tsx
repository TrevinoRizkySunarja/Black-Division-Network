import { fireEvent, screen } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { setRequestTimeout } from '../src/lib/api'
import { ReportScreen } from '../src/screens/ReportScreen'
import { renderApp } from './helpers'

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }))

type Route = { method?: string; path: string; status?: number; body?: unknown; delay?: number; networkError?: boolean }

/** Like mockFetch, but a slow route really can be aborted, the way the app's time-out does it on a phone. */
function abortableFetch(routes: Route[]) {
  global.fetch = jest.fn(
    (url: string, init: RequestInit = {}) =>
      new Promise((resolve, reject) => {
        const method = (init.method ?? 'GET').toUpperCase()
        const route = routes.find((r) => (r.method ?? 'GET') === method && url.split('?')[0].endsWith(r.path))
        if (route?.networkError) return reject(new TypeError('Network request failed'))
        const status = route?.status ?? (route ? 200 : 404)
        const text = JSON.stringify(route?.body ?? {})
        const timer = setTimeout(() => resolve({ status, ok: status >= 200 && status < 300, text: async () => text } as Response), route?.delay ?? 0)
        init.signal?.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        })
      }),
  ) as unknown as typeof fetch
}

const me = { path: '/api/me', body: { id: 1, name: 'Demo Owner', role: 'owner', abilities: ['generate-reports'] } }
const noReports = { path: '/api/reports', body: { data: [], total: 0 } }

beforeEach(async () => {
  await SecureStore.setItemAsync('bd_token', '1|abc')
})

afterEach(() => {
  setRequestTimeout(15_000)
})

describe('ReportScreen', () => {
  it('waits longer than the normal time-out while a report is generated', async () => {
    // Normal requests give up after 50 ms here; generating takes 200 ms, like a slow model call on the server.
    setRequestTimeout(50)
    abortableFetch([me, noReports, { method: 'POST', path: '/api/reports/generate', delay: 200, body: { data: { id: 9, date: '2026-12-22', body: '# Rapport\n- Chats ontvangen: 3' } } }])
    await renderApp(<ReportScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: /nu genereren/i }))

    expect(await screen.findByText(/Chats ontvangen: 3/)).toBeTruthy()
  })

  it('says so in Dutch when the server cannot make the report', async () => {
    abortableFetch([me, noReports, { method: 'POST', path: '/api/reports/generate', status: 503, body: { message: 'agents unavailable' } }])
    await renderApp(<ReportScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: /nu genereren/i }))

    expect(await screen.findByText('Rapport maken lukte niet. Probeer het later opnieuw.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /nu genereren/i })).toBeTruthy()
  })

  it('says the server is unreachable when the network fails', async () => {
    abortableFetch([me, noReports, { method: 'POST', path: '/api/reports/generate', networkError: true }])
    await renderApp(<ReportScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: /nu genereren/i }))

    expect(await screen.findByText('Server niet bereikbaar.')).toBeTruthy()
  })
})
