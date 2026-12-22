import * as SecureStore from 'expo-secure-store'
import { API_URL, TOKEN_KEY } from './config'

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { message?: string; errors?: Record<string, string[]> } = {},
  ) {
    super(body.message ?? `Request failed (${status})`)
  }
}

let REQUEST_TIMEOUT_MS = 15_000
/** Tests shorten the time-out; the app keeps 15 s. */
export function setRequestTimeout(ms: number) {
  REQUEST_TIMEOUT_MS = ms
}

let onUnauthorized: () => void = () => undefined
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

type ApiOptions = {
  method?: string
  json?: unknown
  /** Overrides the default time-out for calls the server legitimately takes long on (report generation). */
  timeoutMs?: number
}

/** Bearer-token fetch for the owner API. A 401 clears the stored token and signs the user out. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.json !== undefined) headers['Content-Type'] = 'application/json'

  // Never wait forever on a bad network: abort after the time-out and report it as unreachable.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  let response: Response
  let text: string
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
      signal: controller.signal,
    })
    // The time-out also covers reading the body: a server can send its headers and then stall.
    text = await response.text()
  } finally {
    clearTimeout(timer)
  }
  const data = text ? JSON.parse(text) : null

  if (response.status === 401) {
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    onUnauthorized()
  }
  if (!response.ok) throw new ApiError(response.status, data ?? {})
  return data as T
}
