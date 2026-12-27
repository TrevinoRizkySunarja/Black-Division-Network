import { expect, it } from 'vitest'
import { PLAYS } from '../fixtures/plays'
import { timelineOf } from './timeline'
import { DISCLAIMER, candleWords, wordsOf } from './words'

it.each(PLAYS.map((p) => [`${p.key} ${p.outcome}`, p] as const))('tells %s in short, honest Dutch', (_n, play) => {
  const said = timelineOf(play).steps.map((s) => wordsOf(play, s))
  const end = said.at(-1)!
  expect(end.title).toMatch(play.outcome === 'win' ? /^Gewonnen: \+.*na kosten$/ : /^Verloren: −.*na kosten$/)
  expect(said[0].text).toContain(play.market)
  expect(said[0].text).toMatch(/2026 tot .*2026/)
  // the outcome is not told before the end
  said.slice(0, -1).forEach((w) => expect(w.title + w.text).not.toMatch(/gewonnen|verloren|na kosten/i))
  said.forEach((w) => expect(w.title + w.text).not.toMatch(/—|–|gegarandeerd|winstgevend|koop nu|advies/i))
})

it('says out loud what a rule does not have', () => {
  const play = { ...PLAYS[0], stop: null, target: null }
  expect(wordsOf(play, timelineOf(play).steps.find((s) => s.kind === 'plan')!).text).toMatch(/geen vaste stop.*Een vast doel is er niet/)
})

it('reads a candle as four prices', () => {
  const w = candleWords(PLAYS[0], 3)
  expect(w.rows.map(([k]) => k)).toEqual(['Open', 'Hoogste', 'Laagste', 'Slot'])
  expect(w.when).toMatch(/\d{2}:\d{2}/)
  expect(DISCLAIMER).toBe('Papier, geen echt geld, geen advies.')
})
