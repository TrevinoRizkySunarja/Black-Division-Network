import { render } from '@testing-library/react-native'
import type { ReactElement } from 'react'
import { AuthProvider } from '../src/lib/auth'
import { ThemeProvider } from '../src/lib/theme'

type Route = { method?: string; path: string; status?: number; body?: unknown | (() => unknown); delay?: number }

export function mockFetch(routes: Route[]) {
  const calls: { method: string; url: string; body: unknown; headers: Record<string, string> }[] = []
  const fn = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? 'GET').toUpperCase()
    calls.push({ method, url, body: init.body ? JSON.parse(String(init.body)) : undefined, headers: (init.headers ?? {}) as Record<string, string> })
    const route = routes.find((r) => (r.method ?? 'GET') === method && url.split('?')[0].endsWith(r.path))
    if (route?.delay) await new Promise((res) => setTimeout(res, route.delay))
    const status = route?.status ?? (route ? 200 : 404)
    // A function as body answers with the state at that moment, for screens that read more than once.
    const body = typeof route?.body === 'function' ? (route.body as () => unknown)() : route?.body
    const text = JSON.stringify(body ?? {})
    return { status, ok: status >= 200 && status < 300, text: async () => text } as Response
  })
  global.fetch = fn as unknown as typeof fetch
  return { fn, calls, callsTo: (path: string, method = 'GET') => calls.filter((c) => c.method === method && c.url.split('?')[0].endsWith(path)) }
}

export const renderApp = (ui: ReactElement) =>
  render(
    <ThemeProvider>
      <AuthProvider>{ui}</AuthProvider>
    </ThemeProvider>,
  )
