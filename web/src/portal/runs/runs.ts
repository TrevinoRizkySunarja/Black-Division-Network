import { ROLES, WORLDS, type Role, type WorldKey } from '../../worlds/worlds'
import { ApiError } from '../../lib/api'
import type { Run, RunRow, RunStatus, RunStep } from '../types'
import type { Tone } from '../ui'

export const TITLE_MAX = 160
export const BRIEF_MAX = 4000

/** In the address: ?nieuw opens the form (with a department chosen, if it names one). */
export const NEW = 'nieuw'

export const RUN_LABEL: Record<RunStatus, string> = {
  queued: 'in de wacht', running: 'bezig', review: 'wacht op jou', approved: 'goedgekeurd', rejected: 'afgewezen', failed: 'mislukt',
}
export const RUN_TONE: Record<RunStatus, Tone> = {
  queued: 'soft', running: 'ok', review: 'warn', approved: 'ok', rejected: 'muted', failed: 'danger',
}
export const isActive = (run: Pick<RunRow, 'status'>) => run.status === 'queued' || run.status === 'running'

/** Trading has no assignments: its team works in the desk and the lab. */
export const RUN_WORLDS = WORLDS.filter((w) => w.key !== 'trading')

/** What a good brief holds, per department. The team has no web access, so what it needs must be in here. */
export const HINTS: Record<Exclude<WorldKey, 'trading'>, string[]> = {
  chatbots: ['welk bedrijf het is en wat klanten daar het vaakst vragen', 'de antwoorden die vaststaan: tijden, prijzen, voorwaarden', 'welke vragen altijd naar een mens moeten'],
  software: ['wie het gebruikt en wat er nu misgaat', 'de drie dingen die het moet kunnen', 'waar het op moet draaien en waar het mee moet praten'],
  growth: ['voor wie je het aanbod maakt en in welke regio', 'wat je verkoopt en voor welke prijs', 'wat je al weet over de markt, met de bron erbij'],
  admin: ['om welke papieren of stappen het gaat', 'hoe het nu loopt en waar het blijft liggen', 'wat de uitkomst moet zijn: een lijst, een brief of een werkwijze'],
  ads: ['wat je adverteert, voor wie en op welk kanaal', 'het budget en wat iemand na de advertentie moet doen', 'bewijs voor elke claim die erin moet'],
  faceless: ['het onderwerp, het kanaal en de lengte', 'de toon, en voor wie het is', 'de feiten die erin moeten, met de bron erbij'],
  data: ['de vraag die je wilt beantwoorden en wat je daarna beslist', 'de cijfers zelf: plak ze in de tekst', 'over welke periode ze gaan en wat er ontbreekt'],
  books: ['het onderwerp en de lezer voor wie het is', 'het soort boek, de lengte en de taal', 'wat je zelf al hebt: een opzet, een hoofdstuk, een titel'],
}

export const DOES: Record<Role, string> = {
  tracker: 'Verzamelt wat bekend is en noemt wat er ontbreekt.',
  predictor: 'Weegt wat werkt, wat mis kan gaan en hoe zeker dat is.',
  commander: 'Beslist het plan en de grenzen.',
  maker: 'Maakt het resultaat.',
  reflector: 'Controleert het resultaat tegen de opdracht, het plan en de grenzen.',
}

export type Link = { id: string; role: Role; label: string; again: boolean; step: RunStep | null }

/** The five roles in order, whatever has come in so far, and behind them the revision if there is one. */
export function chain(steps: RunStep[] = []): Link[] {
  const sorted = [...steps].sort((a, b) => a.position - b.position)
  const used = new Set<RunStep>()
  const five = ROLES.map(({ key, name }): Link => {
    const step = sorted.find((s) => s.role === key) ?? null
    if (step) used.add(step)
    return { id: key, role: key, label: name, again: false, step }
  })
  const more = sorted.filter((s) => !used.has(s)).map((step): Link => ({
    id: `${step.role}-${step.position}`, role: step.role, again: true, step,
    label: step.role === 'maker' ? 'Maker, herziening' : step.role === 'reflector' ? 'Reflector, tweede controle' : `${ROLES.find((r) => r.key === step.role)?.name ?? step.role}, opnieuw`,
  }))
  return [...five, ...more]
}

/** What the last check said. Null while there was no check yet. */
export const lastVerdict = (steps: RunStep[] = []) =>
  [...steps].sort((a, b) => b.position - a.position).find((s) => s.role === 'reflector' && s.verdict)?.verdict ?? null

/** The state in a word or two. Only for who may decide does it wait on `jou`. */
export const labelFor = (status: Run['status'], decides: boolean) => (status === 'review' && !decides ? 'wacht op een keuze' : RUN_LABEL[status])

/** One sentence on where the job is now; also what a screen reader hears when it changes. */
export function progress(run: Run, decides = true): string {
  switch (run.status) {
    case 'queued': return 'In de wacht. Het team begint zodra er plek is.'
    case 'review': return `Het team is klaar. Het resultaat wacht op ${decides ? 'jou' : 'wie deze afdeling leidt'}.`
    case 'approved': return 'Goedgekeurd. Er is niets verstuurd of gepubliceerd.'
    case 'rejected': return 'Afgewezen. Er is niets verstuurd of gepubliceerd.'
    case 'failed': return 'Gestopt: het team kon dit niet afmaken.'
    case 'running': {
      const links = chain(run.steps)
      const at = links.findIndex((l) => l.step?.status === 'running')
      if (at < 0) return 'Het team is bezig.'
      const link = links[at]
      if (link.again) return link.role === 'maker' ? 'Herziening: de Maker past het resultaat aan.' : 'Herziening: de Reflector controleert opnieuw.'
      return `Stap ${at + 1} van 5: de ${link.label} is bezig.`
    }
  }
}

/** The first line of a text without its marks, for a closed step. */
export function preview(markdown: string): string {
  const line = markdown.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== '' && !/^(#|```|~~~|\||-{3,})/.test(l)) ?? markdown.trim().split(/\r?\n/)[0] ?? ''
  return line.replace(/^([-*+>]|\d+[.)])\s+/, '').replace(/\*\*|`/g, '').slice(0, 160)
}

export function duration(from: string | null, to: string | null): string | null {
  if (!from || !to) return null
  const seconds = Math.round((Date.parse(to) - Date.parse(from)) / 1000)
  if (!(seconds >= 0)) return null
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`
}

const staticDemo = () => import.meta.env.VITE_STATIC_DEMO === '1'
/** No answer, or a crash on the other side: nobody knows whether the request was carried out. */
export const isUnknown = (err: unknown) => !(err instanceof ApiError) || (err.status >= 500 && !staticDemo())
/** Only the static demo speaks for itself; other answers of the server get our own words. */
export const demoMessage = (err: unknown) => (staticDemo() && err instanceof ApiError ? (err.body.message ?? null) : null)
