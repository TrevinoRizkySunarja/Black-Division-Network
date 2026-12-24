import { roleName } from './departments'
import type { Role, Run, RunStatus, RunStep } from './types'
import type { Tone } from './ui'

export const RUN_STATUS: Record<RunStatus, { label: string; tone: Tone }> = {
  queued: { label: 'In de wachtrij', tone: 'soft' },
  running: { label: 'Team is bezig', tone: 'signal' },
  review: { label: 'Wacht op jou', tone: 'warn' },
  approved: { label: 'Goedgekeurd', tone: 'ok' },
  rejected: { label: 'Afgewezen', tone: 'muted' },
  failed: { label: 'Mislukt', tone: 'danger' },
}
export const STEP_STATUS: Record<RunStep['status'], { label: string; tone: Tone }> = {
  waiting: { label: 'wacht', tone: 'muted' },
  running: { label: 'bezig', tone: 'signal' },
  done: { label: 'klaar', tone: 'ok' },
  failed: { label: 'mislukt', tone: 'danger' },
}
export const VERDICT: Record<'approved' | 'revise', { label: string; tone: Tone }> = {
  approved: { label: 'Oordeel: akkoord', tone: 'ok' },
  revise: { label: 'Oordeel: moet beter', tone: 'warn' },
}

export const isBusy = (run: Run) => run.status === 'queued' || run.status === 'running'

const TEAM: Role[] = ['tracker', 'predictor', 'commander', 'maker', 'reflector']

/** The steps in order. The five of the team are always there, also before the service has reported them. */
export function stepsOf(run: Run): RunStep[] {
  const known = [...(run.steps ?? [])].sort((a, b) => a.position - b.position)
  const missing = TEAM.map(
    (role, i): RunStep => ({ position: i + 1, role, agent: '', status: 'waiting', output: null, verdict: null, started_at: null, finished_at: null }),
  ).filter((step) => !known.some((k) => k.position === step.position))
  return [...known, ...missing].sort((a, b) => a.position - b.position)
}

/** One sentence about where the run stands; read out when it changes. */
export function progress(run: Run): string {
  const steps = stepsOf(run)
  if (run.status === 'queued') return 'In de wachtrij. Het team begint zo.'
  if (run.status === 'running') {
    const current = steps.find((s) => s.status === 'running')
    if (!current) return 'Het team is bezig.'
    // A revision is either an extra step or the Maker at work again after a "revise".
    const revision = current.position > TEAM.length || (current.role === 'maker' && steps.some((s) => s.verdict === 'revise'))
    const name = roleName(current.role)
    return revision ? `Herziening: ${name} is bezig.` : `Stap ${current.position} van ${TEAM.length}: ${name} is bezig.`
  }
  if (run.status === 'review') return 'Het team is klaar. Het resultaat wacht op jou.'
  if (run.status === 'failed') return 'De opdracht is mislukt. Er is niets verstuurd.'
  return run.status === 'approved' ? 'Goedgekeurd. Er is niets verstuurd of gepubliceerd.' : 'Afgewezen. Er gebeurt niets met dit concept.'
}

/** The last word of the Reflector, or null as long as there is none. */
export const lastVerdict = (run: Run) => stepsOf(run).filter((s) => s.role === 'reflector' && s.verdict).at(-1)?.verdict ?? null
