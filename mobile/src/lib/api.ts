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

let onUnauthorized: () => void = () => undefined
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

/** Bearer-token fetch for the owner API. A 401 clears the stored token and signs the user out. */
export async function api<T>(path: string, options: { method?: string; json?: unknown } = {}): Promise<T> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.json !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (response.status === 401) {
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    onUnauthorized()
  }
  if (!response.ok) throw new ApiError(response.status, data ?? {})
  return data as T
}
