/** Team runs in the exact shapes of the contract (docs: nine-worlds design, "A team run"). */
import { ROLES } from '../../worlds/worlds'
import type { Run, RunStep } from '../types'

const T = (minute: number) => `2026-12-24T09:${String(minute).padStart(2, '0')}:00Z`

export const step = (position: number, status: RunStep['status'] = 'done', extra: Partial<RunStep> = {}): RunStep => {
  const role = extra.role ?? ROLES[position - 1].key
  return {
    position, role, agent: `ads_${role}`, status,
    output: status === 'done' ? `## Notitie\nUitkomst van stap ${position}.` : null,
    verdict: null,
    started_at: status === 'waiting' ? null : T(position),
    finished_at: status === 'done' ? T(position + 1) : null,
    ...extra,
  }
}

export const run = (extra: Partial<Run> = {}): Run => ({
  uuid: 'aaaa-1', department: 'ads', title: 'Advertentie voor de winteractie', brief: 'Drie advertenties voor de winteractie van een fietsenwinkel.',
  status: 'review', result: '# Drie advertenties\n\n**Kop 1:** je fiets klaar voor de winter.', error: null, created_at: T(0), finished_at: null,
  steps: [step(1), step(2), step(3), step(4), step(5, 'done', { verdict: 'approved' })], ...extra,
})

export const running = run({
  status: 'running', result: null,
  steps: [step(1), step(2, 'running'), step(3, 'waiting'), step(4, 'waiting'), step(5, 'waiting')],
})

export const revised = run({
  steps: [
    step(1), step(2), step(3), step(4),
    step(5, 'done', { verdict: 'revise', output: 'De tweede kop belooft korting die niet in de opdracht staat.' }),
    step(6, 'done', { role: 'maker' }),
    step(7, 'done', { role: 'reflector', verdict: 'approved', output: 'De korting is weg.' }),
  ],
})

export const page = (runs: Run[], extra = {}) => ({
  data: runs.map(({ steps: _steps, result: _result, ...row }) => row), total: runs.length, current_page: 1, last_page: 1, ...extra,
})
