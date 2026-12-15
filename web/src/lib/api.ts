/** Fetch wrapper for the Laravel API: cookies + CSRF (Sanctum) and typed errors. */
export class ApiError extends Error {
  status: number
  body: { message?: string; errors?: Record<string, string[]> }

  constructor(status: number, body: ApiError['body']) {
    super(body?.message ?? `Request failed (${status})`)
    this.status = status
    this.body = body ?? {}
  }
}

let base = (import.meta.env.VITE_API_URL as string | undefined) ?? ''
let csrfReady: Promise<void> | null = null

export function setApiBase(url: string) {
  base = url.replace(/\/$/, '')
  csrfReady = null
}

function xsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

async function ensureCsrf() {
  if (xsrfToken()) return
  csrfReady ??= fetch(`${base}/sanctum/csrf-cookie`, { credentials: 'include' }).then(() => undefined)
  await csrfReady
}

export async function apiFetch<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')

  if (method !== 'GET') {
    await ensureCsrf()
    const token = xsrfToken()
    if (token) headers.set('X-XSRF-TOKEN', token)
  }

  let body = init.body
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(init.json)
  }

  const response = await fetch(`${base}${path}`, { ...init, method, headers, body, credentials: 'include' })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) throw new ApiError(response.status, data)
  return data as T
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {}
  return Object.fromEntries(Object.entries(error.body.errors ?? {}).map(([k, v]) => [k, v[0]]))
}
