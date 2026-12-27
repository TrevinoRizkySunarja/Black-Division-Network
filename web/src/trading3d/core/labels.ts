import { ROLES } from '../../worlds/worlds'
import { priceOf } from './format'
import type { Moment, Timeline } from './timeline'
import type { Play } from './types'

/** A short word on the picture. Where it stands follows from `at`; the stage finds the place on the screen. */
export type Label = {
  id: string
  at: { scout: string } | { plane: 'entry' | 'stop' | 'target' } | { candle: number }
  title: string
  text?: string
  tone: 'plain' | 'up' | 'down' | string
}

/** Which words belong to a step. Only what the arrows and planes point at; the rest is text on the page. */
export function labelsOf(play: Play, line: Timeline, step: number): Label[] {
  const s = line.steps[step]
  const price = (p: number) => priceOf(p, play.market)
  const name = (role: string) => ROLES.find((r) => r.key === role)!.name
  const planes: Label[] = [{ id: 'entry', at: { plane: 'entry' }, title: 'Instap', text: price(play.entry.price), tone: 'plain' }]
  if (play.stop !== null) planes.push({ id: 'stop', at: { plane: 'stop' }, title: 'Stop', text: price(play.stop), tone: 'down' })
  if (play.target !== null) planes.push({ id: 'target', at: { plane: 'target' }, title: 'Doel', text: price(play.target), tone: 'up' })
  switch (s.kind) {
    case 'market': return ROLES.map((r) => ({ id: `name-${r.key}`, at: { scout: r.key }, title: r.name, tone: r.key }))
    case 'check': {
      const c = play.checks[s.check]
      return [{ id: `check-${s.check}`, at: { scout: c.bot }, title: name(c.bot), text: price(c.price), tone: c.bot }]
    }
    case 'plan': return planes
    case 'run': return planes
    case 'end': return [...planes, { id: 'exit', at: { scout: 'tracker' }, title: 'Uitstap', text: price(play.exit.price), tone: play.outcome === 'win' ? 'up' : 'down' }]
  }
}

/** How much a label shows: it comes with the thing it names. */
export function labelShow(label: Label, line: Timeline, m: Moment): number {
  const s = line.steps[m.step]
  const k = (m.t - s.start) / (s.end - s.start)
  if ('plane' in label.at) return m[label.at.plane]
  if (label.id.startsWith('check')) return m.checks[s.check]?.arrow ?? 0
  if (label.id === 'exit') return m.outcome
  if (label.id.startsWith('name')) return Math.min(1, Math.max(0, (k - 0.3) / 0.15))
  return 1
}
