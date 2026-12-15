import { waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { mockFetch } from '../test/fetch'
import { mountFromScript } from './embed'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('embed', () => {
  it('mounts into a shadow root using data-key and data-api', async () => {
    const api = mockFetch([{ path: '/api/widget/config', body: { business_name: 'Klant BV', greeting: 'Hallo!', primary_color: '#C2410C', language: 'nl' } }])
    const script = document.createElement('script')
    script.dataset.key = 'abc'
    script.dataset.api = 'https://api.example.test/'
    document.body.appendChild(script)

    const host = mountFromScript(script)

    expect(host.shadowRoot).not.toBeNull()
    expect(document.body.contains(host)).toBe(true)
    await waitFor(() => expect(api.calls[0]?.url).toBe('https://api.example.test/api/widget/config?key=abc'))
    expect(host.shadowRoot!.querySelector('button')).not.toBeNull()
  })

  it('refuses to mount without a key', () => {
    const script = document.createElement('script')
    expect(() => mountFromScript(script)).toThrow(/data-key/)
  })
})
