import type { CSSProperties } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../../lib/api'
import { WORLDS, type WorldKey } from '../../worlds/worlds'
import type { AgentStatus, KnowledgeKind, LockReason, ToolStatus } from '../types'
import type { Tone } from '../ui'

export const DISCLAIMER = 'Papier, geen echt geld, geen advies'

export const STATUS_LABEL: Record<AgentStatus, string> = { running: 'draait', ready: 'workflow klaar', needs_tool: 'wacht op tool' }
export const STATUS_TONE: Record<AgentStatus, Tone> = { running: 'ok', ready: 'soft', needs_tool: 'warn' }
export const TOOL_LABEL: Record<ToolStatus, string> = { connected: 'gekoppeld', internal: 'eigen bouw', not_connected: 'niet gekoppeld' }
export const TOOL_TONE: Record<ToolStatus, Tone> = { connected: 'ok', internal: 'soft', not_connected: 'muted' }

/** Public kinds first: the website chat reads only those (faq, pricing, policy). */
export const KNOWLEDGE: { kind: KnowledgeKind; label: string; public: boolean }[] = [
  { kind: 'faq', label: 'FAQ', public: true },
  { kind: 'pricing', label: 'Prijzen', public: true },
  { kind: 'policy', label: 'Beleid', public: true },
  { kind: 'sop', label: 'Werkwijze', public: false },
  { kind: 'brand_voice', label: 'Toon', public: false },
  { kind: 'contract', label: 'Contracten', public: false },
]

/** The agent detail and the assignments only carry the department key. */
export const DEPARTMENT_NAME: Record<string, string> = Object.fromEntries(WORLDS.map((w) => [w.key, w.name]))
/** For the menu, where nine full names do not fit. */
export const SHORT_NAME: Record<WorldKey, string> = {
  chatbots: 'Chatbots', software: 'Software', growth: 'Marketing', admin: 'Administratie', ads: 'Advertising', faceless: 'Faceless',
  data: 'Data', books: 'Boeken', trading: 'Trading',
}
/** The department's own colour as a CSS variable; worlds.css turns it into a mark that also shows by daylight. */
export const accentStyle = (key: string, accent?: string) =>
  ({ '--w': accent ?? WORLDS.find((w) => w.key === key)?.accent ?? 'var(--bd-muted)' }) as CSSProperties

/** Spec decision 5. Used only where the API sends no `locked` flag (the trading agent list). */
const LOCKED_SLUGS = new Set(['tracker', 'predictor', 'commander', 'risk', 'news', 'archivist'])
export const slugOf = (key: string) => key.slice(key.indexOf('.') + 1)
export const isLocked = (key: string, locked: boolean | undefined) => locked ?? LOCKED_SLUGS.has(slugOf(key))
/** The API's locked_reason wins; without one (trading list) the archivist is the legal lock (GDPR), the rest safety. */
export const lockLabel = (key: string, reason?: LockReason | null) =>
  `vergrendeld: ${reason ?? (slugOf(key) === 'archivist' ? 'wettelijk' : 'veiligheid')}`

const eurFormat = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const eurSignedFormat = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', signDisplay: 'exceptZero' })
const pctFormat = new Intl.NumberFormat('nl-NL', { style: 'percent', maximumFractionDigits: 1 })
const amountFormat = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 8 })
export const eur = (v: string | number) => eurFormat.format(Number(v))
export const eurSigned = (v: string | number) => eurSignedFormat.format(Number(v))
export const pct = (v: number) => pctFormat.format(v)
export const amount = (v: string) => amountFormat.format(Number(v))
export const pnlTone = (v: string | number) => (Number(v) > 0 ? 'text-ok' : Number(v) < 0 ? 'text-danger' : 'text-muted')

/** PATCH /api/agents/{key}; resolves to an error message, or null when it worked. */
export async function patchAgent(key: string, json: { enabled?: boolean; workflow?: string }): Promise<string | null> {
  try {
    await apiFetch(`/api/agents/${encodeURIComponent(key)}`, { method: 'PATCH', json })
    return null
  } catch (err) {
    if (err instanceof ApiError && err.status === 422) {
      const fields = fieldErrors(err)
      return fields.enabled ?? fields.workflow ?? err.body.message ?? 'Deze wijziging is niet toegestaan.'
    }
    if (err instanceof ApiError && err.status === 403) return 'Geen toegang: je rol mag agents niet wijzigen.'
    return 'Opslaan lukte niet. Probeer het opnieuw.'
  }
}
