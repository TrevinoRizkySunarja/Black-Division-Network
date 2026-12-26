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

/** widget.js on a client site talks to our API cross-origin: no cookies, so no CSRF either (Sanctum only
 * applies CSRF to our own stateful domains). The client site's origin must be in BD_ALLOWED_ORIGINS. */
function isCrossOrigin(): boolean {
  if (!base) return false
  try {
    return new URL(base).origin !== window.location.origin
  } catch {
    return false
  }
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
  if (import.meta.env.VITE_STATIC_DEMO === '1') return (await import('../demo/demoApi')).demoFetch(path, method, init.json) as Promise<T>
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')

  const cross = isCrossOrigin()
  if (method !== 'GET' && !cross) {
    await ensureCsrf()
    const token = xsrfToken()
    if (token) headers.set('X-XSRF-TOKEN', token)
  }

  let body = init.body
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(init.json)
  }

  const response = await fetch(`${base}${path}`, { ...init, method, headers, body, credentials: cross ? 'omit' : 'include' })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) throw new ApiError(response.status, data)
  return data as T
}

/**
 * POST with a file, and how far it is (0 to 1). fetch cannot tell that, so this is an XMLHttpRequest with the same
 * cookies, CSRF token and errors as apiFetch. A lost connection rejects with a TypeError, a stopped one with an AbortError.
 */
export async function apiUpload<T>(path: string, form: FormData, onProgress: (part: number) => void, signal?: AbortSignal): Promise<T> {
  if (import.meta.env.VITE_STATIC_DEMO === '1') {
    onProgress(1)
    return (await import('../demo/demoApi')).demoFetch(path, 'POST', Object.fromEntries(form)) as Promise<T>
  }
  await ensureCsrf()
  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', `${base}${path}`)
    request.withCredentials = true
    request.setRequestHeader('Accept', 'application/json')
    const token = xsrfToken()
    if (token) request.setRequestHeader('X-XSRF-TOKEN', token)
    request.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total) }
    request.onerror = () => reject(new TypeError('Failed to upload'))
    request.onabort = () => reject(new DOMException('Upload stopped', 'AbortError'))
    request.onload = () => {
      let data = null
      try {
        data = request.responseText ? JSON.parse(request.responseText) : null
      } catch {
        // a proxy or web server answered with a page of its own (413 for a file that is too big)
      }
      if (request.status >= 200 && request.status < 300) resolve(data as T)
      else reject(new ApiError(request.status, data))
    }
    signal?.addEventListener('abort', () => request.abort(), { once: true })
    if (signal?.aborted) return request.onabort?.(new ProgressEvent('abort'))
    request.send(form)
  })
}

/** Parse the filename from a Content-Disposition header; falls back to `fallback` when absent or unsafe. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback
  const star = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)
  const plain = header.match(/filename\s*=\s*"?([^";]+)"?/i)
  let name = fallback
  try {
    name = star ? decodeURIComponent(star[1].trim()) : plain ? plain[1].trim() : fallback
  } catch {
    name = fallback
  }
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim()
  return name || fallback
}

/** GET a binary file (e.g. an export) with the session cookie; errors become ApiError like apiFetch. */
export async function apiDownload(path: string, headers: Record<string, string> = {}, fallback = 'export.xlsx'): Promise<{ blob: Blob; filename: string }> {
  if (import.meta.env.VITE_STATIC_DEMO === '1') throw new ApiError(503, { message: 'Dit is een testversie: bestanden downloaden kan alleen met de server erbij.' })
  const response = await fetch(`${base}${path}`, { method: 'GET', headers, credentials: isCrossOrigin() ? 'omit' : 'include' })
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }
    throw new ApiError(response.status, data)
  }
  const blob = await response.blob()
  return { blob, filename: filenameFromDisposition(response.headers.get('Content-Disposition'), fallback) }
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {}
  return Object.fromEntries(Object.entries(error.body.errors ?? {}).map(([k, v]) => [k, v[0]]))
}

/** Downloads a file and hands it to the browser under its own name. */
export async function saveDownload(path: string, headers: Record<string, string> = {}, fallback = 'bestand'): Promise<void> {
  const { blob, filename } = await apiDownload(path, headers, fallback)
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
