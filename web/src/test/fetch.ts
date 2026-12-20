import { vi } from 'vitest'

export type Route = { method?: string; path: string | RegExp; status?: number; body?: unknown; once?: boolean; blob?: Blob; headers?: Record<string, string> }

/** Minimal fetch mock: first matching route wins; records every call. */
export function mockFetch(routes: Route[]) {
  const calls: { method: string; url: string; body: unknown }[] = []
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const index = routes.findIndex(
      (r) => (r.method ?? 'GET') === method && (typeof r.path === 'string' ? url.split('?')[0].endsWith(r.path) : r.path.test(url)),
    )
    const route = routes[index]
    if (route?.once) routes.splice(index, 1)
    if (!route) return new Response(JSON.stringify({ message: 'not mocked' }), { status: 404 })
    if (route.blob) return new Response(route.blob, { status: route.status ?? 200, headers: route.headers })
    return new Response(route.status === 204 ? null : JSON.stringify(route.body ?? {}), {
      status: route.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...route.headers },
    })
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls, callsTo: (path: string, method = 'GET') => calls.filter((c) => c.method === method && c.url.split('?')[0].endsWith(path)) }
}
