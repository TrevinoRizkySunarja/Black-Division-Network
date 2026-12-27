import { describe, expect, it } from 'vitest'
import { PLAYS } from '../fixtures/plays'
import { labelShow, labelsOf } from './labels'
import { momentAt, timelineOf } from './timeline'

const play = PLAYS[0]
const line = timelineOf(play)
const at = (kind: string) => line.steps.findIndex((s) => s.kind === kind)

describe('the words on the picture', () => {
  it('introduces the five by name, then only names who is at work', () => {
    expect(labelsOf(play, line, at('market')).map((l) => l.title)).toEqual(['Tracker', 'Predictor', 'Commander', 'Maker', 'Reflector'])
    expect(labelsOf(play, line, at('check'))).toHaveLength(1)
  })
  it('names only levels that exist', () => {
    const bare = { ...play, stop: null, target: null }
    expect(labelsOf(bare, line, at('plan')).map((l) => l.id)).toEqual(['entry'])
    expect(labelsOf({ ...play, stop: 1, target: 2 }, line, at('plan')).map((l) => l.id)).toEqual(['entry', 'stop', 'target'])
  })
  it('shows a word no earlier than the thing it names', () => {
    line.steps.forEach((s, i) => labelsOf(play, line, i).forEach((l) => {
      if (s.kind === 'end' && l.id !== 'exit') return
      if (s.kind === 'run') return
      expect(labelShow(l, line, momentAt(play, line, s.start)), `${s.kind} ${l.id}`).toBeLessThan(0.05)
      expect(labelShow(l, line, momentAt(play, line, s.rest)), `${s.kind} ${l.id}`).toBeGreaterThan(0.95)
    }))
  })
})
