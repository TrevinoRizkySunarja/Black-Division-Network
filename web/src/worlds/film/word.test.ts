import { describe, expect, it } from 'vitest'
import { WORLDS } from '../worlds'
import { GLYPHS } from './glyphs'
import { layoutWord, wordLines } from './word'

describe('the giant word', () => {
  it('stays on one line when wide, except where one line would be too small to be giant', () => {
    expect(wordLines('ANTWOORD', false)).toEqual(['ANTWOORD'])
    expect(wordLines('ZONDER GEZICHT', false)).toEqual(['ZONDER', 'GEZICHT'])
  })

  it('breaks at a syllable on a tall screen, and loses no letter', () => {
    expect(wordLines('ANTWOORD', true)).toEqual(['ANT', 'WOORD'])
    expect(wordLines('OP ORDE', true)).toEqual(['OP', 'ORDE'])
    for (const { word } of WORLDS) {
      for (const tall of [true, false]) {
        const lines = wordLines(word, tall)
        expect(lines.join('')).toBe(word.replace(' ', ''))
        if (tall) for (const line of lines) expect(line.length).toBeLessThanOrEqual(7)
      }
    }
  })

  it('has an outline for every letter it needs', () => {
    for (const { word } of [...WORLDS, { word: 'SAMEN' }]) {
      for (const c of word.replace(' ', '')) {
        expect(GLYPHS.wide[c], c).toBeDefined()
        expect(GLYPHS.tall[c], c).toBeDefined()
      }
    }
  })

  it('fills the asked width with every line, centred, without letters on top of each other', () => {
    for (const { word } of WORLDS) {
      for (const tall of [true, false]) {
        const { letters, height } = layoutWord(word, tall, 6)
        expect(height).toBeGreaterThan(0.5)
        const rows = new Set(letters.map((l) => l.line))
        for (const row of rows) {
          const line = letters.filter((l) => l.line === row)
          const left = line[0].x
          const last = line.at(-1)!
          expect(last.x + last.advance).toBeCloseTo(3, 1)
          expect(left).toBeCloseTo(-3, 1)
          line.slice(1).forEach((l, i) => expect(l.x).toBeCloseTo(line[i].x + line[i].advance, 5))
        }
        const ys = letters.flatMap((l) => [l.y, l.y + l.scaleY])
        expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(0, 5)
      }
    }
  })
})
