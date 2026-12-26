import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { asText, builtInText, forgetPublishedText, knownText, publishedText } from './text'
import { WORLDS } from './worlds'

const good = () => ({ ...builtInText('chatbots'), line: 'Een nieuwe regel.' })
const answer = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

describe('the shape of a text', () => {
  it('accepts the text that comes with the site, for every world', () => {
    for (const { key } of WORLDS) expect(asText(builtInText(key)), key).toEqual(builtInText(key))
  })

  it.each([
    ['nothing', null],
    ['a string', 'tekst'],
    ['an empty line', { ...good(), line: '  ' }],
    ['two facts', { ...good(), facts: ['a', 'b'] }],
    ['nine things you get', { ...good(), get: Array(9).fill('a') }],
    ['nothing needed', { ...good(), need: [] }],
    ['two steps', { ...good(), steps: good().steps.slice(1) }],
    ['a step without text', { ...good(), steps: [{ title: 'a' }, ...good().steps.slice(1)] }],
    ['an object where text belongs', { ...good(), intro: { html: '<b>a</b>' } }],
  ])('refuses %s', (_, value) => expect(asText(value)).toBeNull())

  it('drops everything that was not agreed', () => {
    expect(asText({ ...good(), price: 'gratis' })).not.toHaveProperty('price')
  })
})

describe('the published text', () => {
  beforeEach(() => forgetPublishedText())
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); forgetPublishedText() })

  it('is asked for once and then known', async () => {
    const fetch = answer({ data: good() })
    vi.stubGlobal('fetch', fetch)
    expect(knownText('chatbots').line).toBe(builtInText('chatbots').line)
    expect((await publishedText('chatbots'))?.line).toBe('Een nieuwe regel.')
    await publishedText('chatbots')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(knownText('chatbots').line).toBe('Een nieuwe regel.')
  })

  it.each([
    ['nothing published', answer({ data: null })],
    ['a server error', answer({ message: 'nee' }, 500)],
    ['a page instead of data', answer('<!doctype html>')],
    ['a wrong shape', answer({ data: { line: 'alleen dit' } })],
    ['no network', vi.fn(async () => { throw new TypeError('offline') })],
  ])('falls back to the built-in text: %s', async (_, fetch) => {
    vi.stubGlobal('fetch', fetch)
    await expect(publishedText('books')).resolves.toBeNull()
    expect(knownText('books')).toEqual(builtInText('books'))
  })

  it('sends no request from the static build', async () => {
    const fetch = answer({ data: good() })
    vi.stubGlobal('fetch', fetch)
    vi.stubEnv('VITE_STATIC_DEMO', '1')
    await expect(publishedText('chatbots')).resolves.toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})
