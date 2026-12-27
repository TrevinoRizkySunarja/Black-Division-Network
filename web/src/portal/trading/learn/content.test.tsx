/** Every real file of the learning material (api/resources/trading) has to fit these pages. Files that are not there yet are skipped. */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWNER } from '../../../test/auth'
import { mockFetch } from '../../../test/fetch'
import { tradingTeam } from '../../company/fixtures'
import { renderPortal } from '../../company/section/testing'
import { forgetLibrary } from '../api'
import { ruleOf } from '../names'
import type { Block, Libraries, LibraryName } from '../types'
import { isRight, rightAnswer } from './checks'
import { LEARN, PARTS, linkOf, webUrl } from './places'

vi.mock('../../../trading3d/CandleStage.tsx', () => ({ CandleStage: () => null }))
const files = import.meta.glob<{ default: unknown }>('../../../../../api/resources/trading/*.json', { eager: true })
const real = Object.fromEntries(Object.entries(files).map(([path, m]) => [path.match(/([\w-]+)\.json$/)![1], m.default])) as Partial<Libraries>
const names = (Object.keys(real) as LibraryName[]).filter((n) => PARTS.some((p) => p.path === n))
const routes = [OWNER, { path: '/api/departments/trading', body: tradingTeam }, { path: '/api/trading/assignments', body: { done: [] } }, ...names.map((n) => ({ path: `/api/trading/library/${n}`, body: real[n] }))]

vi.setConfig({ testTimeout: 120_000 })
beforeEach(() => { vi.stubGlobal('scrollTo', vi.fn()); forgetLibrary() })
afterEach(() => vi.unstubAllGlobals())

const keysOf: Partial<Record<LibraryName, (d: never) => { key: string }[]>> = {
  basics: (d: Libraries['basics']) => d.lessons, candles: (d: Libraries['candles']) => d.patterns, strategies: (d: Libraries['strategies']) => d.items, assignments: (d: Libraries['assignments']) => d.items,
}

it.skipIf(names.length === 0).each(names)('%s.json renders, on its own page and for each of its items', async (name) => {
  mockFetch(routes)
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const items = keysOf[name]?.(real[name] as never) ?? []
  expect(new Set(items.map((i) => i.key)).size).toBe(items.length)
  for (const path of [name, ...items.map((i) => `${name}/${i.key}`)]) {
    renderPortal(`${LEARN}/${path}`)
    expect(await screen.findByText(/^Nagekeken op \d+ \S+ \d{4}\./, undefined, { timeout: 5000 }), path).toBeInTheDocument()
    expect(document.body.textContent, path).not.toMatch(/undefined|\bNaN\b|\[object/)
    cleanup()
  }
  // among them: two items with the same key or text in one list
  expect(error.mock.calls.map((c) => c.map(String).join(' ')).filter((t) => !/act\(/.test(t))).toEqual([])
  error.mockRestore()
})

describe('what the files point at', () => {
  const bodies: [string, Block[]][] = [...(real.basics?.lessons ?? []).map((l) => [l.key, l.body] as [string, Block[]]), ...(real.prices?.topics ?? []).map((t) => [t.key, t.body] as [string, Block[]])]
  it.runIf(bodies.length > 0)('uses blocks, patterns and strategies that exist', () => {
    for (const [key, body] of bodies) {
      for (const b of body) {
        expect(Object.keys(b)[0], key).toMatch(/^(p|h|list|example|warn|tool|candle|play)$/)
        if ('candle' in b && real.candles) expect(real.candles.patterns.map((p) => p.key), key).toContain(b.candle)
        if ('play' in b) expect(ruleOf(b.play), `${key}: ${b.play}`).toBeDefined()
        if ('tool' in b) expect(['size', 'costs', 'rr', 'loss_recovery'], key).toContain(b.tool)
      }
    }
  })

  it.runIf(real.strategies)('marks exactly the rules of the lab as tested', () => {
    for (const s of real.strategies!.items) if (s.tested) expect(ruleOf(s.key), s.key).toBeDefined()
  })

  it.runIf(real.assignments)('has an answer that its own check accepts, and links that lead somewhere', () => {
    for (const a of real.assignments!.items) {
      if (a.kind !== 'open') expect(isRight(a, rightAnswer(a)), a.key).toBe(true)
      if (a.kind === 'choice') expect(a.options, a.key).toContain(rightAnswer(a))
      for (const link of a.links) {
        const to = linkOf(link)
        expect(to, `${a.key}: ${JSON.stringify(link)}`).not.toBeNull()
        const [, part, key] = to!.to?.match(/learn\/(\w+)\/([\w-]+)$/) ?? []
        const known = part && real[part as LibraryName] ? keysOf[part as LibraryName]?.(real[part as LibraryName] as never) : undefined
        if (known) expect(known.map((k) => k.key), a.key).toContain(key)
      }
    }
  })

  it.runIf(real.candles)('draws candles that can exist', () => {
    for (const p of real.candles!.patterns) {
      for (const [o, h, l, c] of p.rows) expect(h >= Math.max(o, c) && l <= Math.min(o, c), p.key).toBe(true)
      expect(p.mark[0] <= p.mark[1] && p.mark[0] >= 0 && p.mark[1] < p.rows.length, p.key).toBe(true)
    }
  })

  it.runIf(real.videos)('has videos that can be played', () => {
    for (const v of real.videos!.items) expect(v.id, v.title).toMatch(/^[\w-]{11}$/)
  })

  it.runIf(real.brokers)('names a register and a source for every broker', () => {
    for (const b of real.brokers!.items) expect(webUrl(b.register_url) && b.sources.length > 0, b.name).toBeTruthy()
  })
})
