import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { CONTENT } from './content'
import type { WorldKey } from './worlds'

/**
 * The part of a world's page that can be written in the portal. Plain text, never HTML. The status, the prices, the
 * example, the team and "wat we nooit doen" are promises, so they stay in content.ts.
 */
export type TextStep = { title: string; text: string }
export type Text = {
  line: string
  facts: [string, string, string]
  intro: string
  /** 3 to 8 */
  get: string[]
  steps: [TextStep, TextStep, TextStep]
  /** 1 to 8 */
  need: string[]
}

/** The text that comes with the site. */
export function builtInText(key: WorldKey): Text {
  const { line, facts, intro, get, steps, need } = CONTENT[key]
  return {
    line,
    facts: [...facts],
    intro,
    get: [...get],
    steps: steps.map(({ title, text }) => ({ title, text })) as Text['steps'],
    need: [...need],
  }
}

const filled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const list = (v: unknown, min: number, max: number): v is string[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(filled)

/** An answer from outside becomes a Text only when every part is there and has the agreed shape. */
export function asText(value: unknown): Text | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  if (!filled(v.line) || !filled(v.intro) || !list(v.facts, 3, 3) || !list(v.get, 3, 8) || !list(v.need, 1, 8)) return null
  if (!Array.isArray(v.steps) || v.steps.length !== 3) return null
  const steps = v.steps.map((s: unknown) => {
    const step = (s ?? {}) as Record<string, unknown>
    return filled(step.title) && filled(step.text) ? { title: step.title, text: step.text } : null
  })
  if (steps.includes(null)) return null
  return { line: v.line, facts: v.facts as Text['facts'], intro: v.intro, get: v.get, steps: steps as Text['steps'], need: v.need }
}

/** Per visit one request per world. A failed one is forgotten, so the next page view may try again. */
const asked = new Map<WorldKey, Promise<Text | null>>()
const known = new Map<WorldKey, Text>()

/** The published text of a world, or null when there is none. Never rejects. Asking early makes the page open with it. */
export function publishedText(key: WorldKey): Promise<Text | null> {
  // the static build has no server to ask
  if (import.meta.env.VITE_STATIC_DEMO === '1') return Promise.resolve(null)
  let answer = asked.get(key)
  if (!answer) {
    answer = apiFetch<{ data?: unknown } | null>(`/api/public/departments/${key}/page`).then(
      (body) => {
        const text = asText(body?.data)
        if (text) known.set(key, text)
        return text
      },
      () => { asked.delete(key); return null },
    )
    asked.set(key, answer)
  }
  return answer
}

/** What there is to show right now. */
export const knownText = (key: WorldKey): Text => known.get(key) ?? builtInText(key)

/** Only for tests: forget what was asked. */
export function forgetPublishedText() { asked.clear(); known.clear() }

/**
 * The text to show for a world: the built-in one, or the published one as soon as it is there. Someone who is already
 * reading keeps the text they started with, so nothing moves under their eyes.
 */
export function useWorldText(key: WorldKey, given?: Text): Text {
  const [late, setLate] = useState<{ key: WorldKey; text: Text } | null>(null)
  useEffect(() => {
    if (given) return
    let here = true
    void publishedText(key).then((text) => {
      if (here && text && window.scrollY < window.innerHeight * 0.3) setLate({ key, text })
    })
    return () => { here = false }
  }, [key, given])
  // what was known when the page opened; reading a Map is safe here because it is only ever filled, per key once
  const [start, setStart] = useState(() => ({ key, text: known.get(key) }))
  if (start.key !== key) setStart({ key, text: known.get(key) })
  return given ?? (late?.key === key ? late.text : null) ?? (start.key === key ? start.text : undefined) ?? builtInText(key)
}
