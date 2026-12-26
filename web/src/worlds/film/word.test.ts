import { describe, expect, it } from 'vitest'
import { WORLDS } from '../worlds'
import { GLYPHS } from './glyphs'
import { COVERED, LIMITS, fitWord, layoutWord, makeRoom } from './word'

const WORDS = [...WORLDS.map((w) => w.word), 'SAMEN']
const WINDOWS = [[1850, 915], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1000, 1000], [844, 390], [390, 844], [360, 640], [320, 568], [768, 1024]]
  .map(([width, height]) => ({ width, height }))
const all = WINDOWS.flatMap((window) => WORDS.map((word) => ({ word, window, fit: fitWord(word, window) })))

describe('the word behind the object', () => {
  it('stays inside the limits on every window: it is there to be read', () => {
    for (const { word, window, fit } of all) {
      const limit = LIMITS[fit.tall ? 'tall' : 'wide']
      const where = `${word} at ${window.width}x${window.height}`
      expect(fit.width, where).toBeLessThanOrEqual(limit.width + 1e-9)
      expect(fit.height, where).toBeLessThanOrEqual(limit.height + 1e-9)
      expect(fit.width > limit.width * 0.96 || fit.height > limit.height * 0.91, `${where} uses the room it has`).toBe(true)
    }
  })

  it('keeps letters large enough to read at a glance', () => {
    for (const { word, window, fit } of all) expect(fit.cap * window.height, `${word} at ${window.width}x${window.height}`).toBeGreaterThan(38)
  })

  it('stands under the menu', () => {
    for (const { window, fit } of all) expect(fit.top * window.height).toBeGreaterThan(64)
  })

  it('is one line on a wide window, and on a phone wherever the word allows it', () => {
    for (const word of WORDS) expect(fitWord(word, { width: 1850, height: 915 }).lines, word).toEqual([word])
    for (const word of ['ANTWOORD', 'BOUWEN', 'OP ORDE', 'BEWIJS']) expect(fitWord(word, { width: 390, height: 844 }).lines).toEqual([word])
    expect(fitWord('ZONDER GEZICHT', { width: 390, height: 844 }).lines).toEqual(['ZONDER', 'GEZICHT'])
  })

  it('never loses a letter in a break', () => {
    for (const { word, fit } of all) expect(fit.lines.join('').replaceAll(' ', '')).toBe(word.replace(' ', ''))
  })

  it('moves the picture down until the object covers at most a quarter of a letter, and no further', () => {
    for (const { fit } of all) {
      for (const objectTop of [0.05, 0.2, 0.3, 0.6]) {
        const down = makeRoom(fit, objectTop)
        const covered = (fit.bottom - (objectTop + down)) / fit.cap
        expect(covered).toBeLessThanOrEqual(COVERED)
        if (down === 0) expect(objectTop).toBeGreaterThanOrEqual(fit.bottom - fit.cap * COVERED)
      }
    }
  })
})

describe('the letters', () => {
  it('has an outline for every letter it needs', () => {
    for (const word of WORDS) {
      for (const c of word.replace(' ', '')) {
        expect(GLYPHS.wide[c], c).toBeDefined()
        expect(GLYPHS.tall[c], c).toBeDefined()
      }
    }
  })

  it('fills the asked width with every line, centred, without letters on top of each other', () => {
    for (const { fit } of all) {
      const { letters, height } = layoutWord(fit.lines, fit.tall, 6)
      expect(letters.map((l) => l.char).join('')).toBe(fit.lines.join('').replaceAll(' ', ''))
      for (const row of new Set(letters.map((l) => l.line))) {
        const line = letters.filter((l) => l.line === row)
        const last = line.at(-1)!
        expect(line[0].x).toBeCloseTo(-3, 5)
        expect(last.x + last.advance).toBeCloseTo(3, 5)
        line.slice(1).forEach((l, i) => expect(l.x).toBeGreaterThanOrEqual(line[i].x + line[i].advance - 1e-9))
      }
      const ys = letters.flatMap((l) => [l.y, l.y + l.scaleY])
      expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(0, 5)
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(height, 5)
    }
  })
})
