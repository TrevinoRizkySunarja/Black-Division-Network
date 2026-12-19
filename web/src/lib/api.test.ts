import { afterEach, describe, expect, it } from 'vitest'
import { mockFetch } from '../test/fetch'
import { apiFetch, setApiBase } from './api'

afterEach(() => setApiBase(''))

describe('apiFetch', () => {
  it('same origin: sends cookies and fetches the CSRF cookie before a POST', async () => {
    const api = mockFetch([{ path: '/sanctum/csrf-cookie', status: 204 }, { method: 'POST', path: '/api/chat', body: { ok: true } }])
    await apiFetch('/api/chat', { method: 'POST', json: {} })

    expect(api.calls.map((c) => c.url)).toEqual(['/sanctum/csrf-cookie', '/api/chat'])
    expect(api.fn.mock.calls[1][1]?.credentials).toBe('include')
  })

  it('cross origin (widget.js on a client site): no cookies and no CSRF round trip', async () => {
    setApiBase('https://api.blackdivision.example')
    const api = mockFetch([{ method: 'POST', path: '/api/chat', body: { ok: true } }])
    await apiFetch('/api/chat', { method: 'POST', json: {} })

    expect(api.calls.map((c) => c.url)).toEqual(['https://api.blackdivision.example/api/chat'])
    expect(api.fn.mock.calls[0][1]?.credentials).toBe('omit')
  })
})
