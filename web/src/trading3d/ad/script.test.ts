import { describe, expect, it } from 'vitest'
import { PLAYS } from '../fixtures/plays'
import { momentAt, timelineOf } from '../core/timeline'
import { CAPTIONS, CLOSING, FPS, LENGTH, shotAt, stageTime } from './script'

const line = timelineOf(PLAYS[0])

describe('the short film', () => {
  it('lasts 20 to 25 seconds', () => { expect(LENGTH).toBeGreaterThanOrEqual(20); expect(LENGTH).toBeLessThanOrEqual(25) })
  it('gives every caption time to be read and shows one at a time', () => {
    CAPTIONS.forEach((c, i) => {
      expect(c.to - c.from).toBeGreaterThan(1 + c.text.split(' ').length * 0.3)
      if (i) expect(c.from).toBeGreaterThan(CAPTIONS[i - 1].to)
    })
  })
  it('closes with the agreed words and never shows a figure or a promise', () => {
    expect(CLOSING).toEqual({ title: 'Night Operations.', text: 'Oefenagent. Papier, geen echt geld, geen advies.' })
    const all = [...CAPTIONS.map((c) => c.text), CLOSING.title, CLOSING.text].join(' ')
    expect(all).not.toMatch(/\d|%|€|—|winst|verdien|rendement|beter|leert|slimmer/i)
  })
  it('only goes forward, without a jump', () => {
    let last = stageTime(line, 0)
    for (let f = 1; f <= LENGTH * FPS; f++) {
      const now = stageTime(line, f / FPS)
      expect(now).toBeGreaterThanOrEqual(last)
      expect(now - last).toBeLessThan(0.2)
      last = now
    }
    expect(momentAt(PLAYS[0], line, last).outcome).toBe(1)
  })
  it('starts and ends in the dark', () => {
    expect(shotAt(0).fade).toBe(0)
    expect(shotAt(LENGTH - 1 / FPS).fade).toBeCloseTo(0)
    expect(shotAt(LENGTH - 1.5)).toMatchObject({ close: 1, fade: 1, show: 0 })
  })
})
