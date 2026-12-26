import { isTall } from './frame'
import { GLYPHS } from './glyphs'

/** Dutch syllable breaks, for a window so narrow that one line leaves no readable letters. */
const SYLLABLES: Record<string, string[]> = {
  ANTWOORD: ['ANT', 'WOORD'], BOUWEN: ['BOU', 'WEN'], VINDEN: ['VIN', 'DEN'], GEZIEN: ['GE', 'ZIEN'],
  INZICHT: ['IN', 'ZICHT'], UITGEVEN: ['UIT', 'GEVEN'], BEWIJS: ['BE', 'WIJS'], SAMEN: ['SA', 'MEN'],
}

export type Letter = {
  char: string
  line: number
  /** position in the whole word, for effects that run through it */
  order: number
  /** left edge and baseline, with the middle of the block at 0,0 */
  x: number
  y: number
  advance: number
  /** size of a capital */
  scaleX: number
  scaleY: number
}

/** Letters are a little taller than drawn, most on a phone: more word in the same width. */
const STRETCH = { tall: 1.28, wide: 1.06 }
/** space between two lines, as a share of the width */
const LEADING = 0.03

/** The width of a line in capitals of size 1. A pair of short words on one line keeps a gap. */
const GAP = 0.32
function unitsOf(line: string, tall: boolean): number {
  const set = GLYPHS[tall ? 'tall' : 'wide']
  return [...line].reduce((sum, c) => sum + (c === ' ' ? GAP : set[c][0] / 1000), 0)
}
const capOf = (line: string, tall: boolean, width: number) => (width / unitsOf(line, tall)) * STRETCH[tall ? 'tall' : 'wide']
const heightOf = (lines: string[], tall: boolean, width: number) =>
  lines.reduce((sum, line) => sum + capOf(line, tall, width), 0) + (lines.length - 1) * LEADING * width

/** Every line gets the full width, in the unit of `width`. The middle of the block is at 0,0. */
export function layoutWord(lines: string[], tall: boolean, width: number): { letters: Letter[]; height: number } {
  const set = GLYPHS[tall ? 'tall' : 'wide']
  const height = heightOf(lines, tall, width)
  const letters: Letter[] = []
  let y = height / 2
  lines.forEach((text, line) => {
    const scaleX = width / unitsOf(text, tall)
    const scaleY = capOf(text, tall, width)
    y -= scaleY
    let x = -width / 2
    for (const char of text) {
      const advance = (char === ' ' ? GAP : set[char][0] / 1000) * scaleX
      if (char !== ' ') letters.push({ char, line, order: letters.length, x, y, advance, scaleX, scaleY })
      x += advance
    }
    y -= LEADING * width
  })
  return { letters, height }
}

// ------------------------------------------------------------------ how large, and where

/** The largest share of the window a word may take. Bigger than this and nobody reads it. */
export const LIMITS = { wide: { width: 0.62, height: 0.24 }, tall: { width: 0.86, height: 0.24 } }
/** The letters have depth, and seen a little from the side that depth takes room too. */
const AIM = { width: 0.97, height: 0.9 }
/** At most this share of a letter's height may stand behind the object. */
export const COVERED = 0.25
/** the menu, in CSS pixels, and the air under it */
const MENU = 64
const AIR = 0.022
/** another line is worth it only when the letters grow a good deal */
const WORTH = 1.25

export type WordFit = {
  lines: string[]
  /** condensed letters, for upright windows */
  tall: boolean
  /** shares of the width and the height of the window; `cap` is the smallest capital */
  width: number
  height: number
  cap: number
  /** upper and lower edge, from the top of the window */
  top: number
  bottom: number
}

/** The size and place of a word in a window of these CSS pixels: under the menu, inside LIMITS, letters as large as that allows. */
export function fitWord(word: string, window: { width: number; height: number }): WordFit {
  const aspect = window.width / window.height
  const tall = isTall(aspect)
  const limit = LIMITS[tall ? 'tall' : 'wide']
  const sized = (lines: string[]) => {
    // everything in shares of the window's height
    const width = Math.min(limit.width * AIM.width * aspect, (limit.height * AIM.height) / heightOf(lines, tall, 1))
    return { lines, width, cap: Math.min(...lines.map((line) => capOf(line, tall, width))) }
  }
  let best = sized([word])
  for (const lines of [word.split(' '), SYLLABLES[word]]) {
    if (!lines || lines.length < 2) continue
    // a word of one piece is only broken where a phone would show it in tiny letters
    if (!word.includes(' ') && best.cap > 0.055) continue
    const other = sized(lines)
    if (other.cap > best.cap * WORTH) best = other
  }
  const top = MENU / window.height + AIR
  const height = heightOf(best.lines, tall, best.width)
  return { lines: best.lines, tall, width: best.width / aspect, height, cap: best.cap, top, bottom: top + height }
}

/**
 * How far the picture has to go down (share of the window's height), so that an object whose top edge stands at
 * `objectTop` covers no more of the lowest letters than COVERED allows. A little less, because the object floats.
 */
export function makeRoom(fit: Pick<WordFit, 'cap' | 'bottom'>, objectTop: number): number {
  return Math.max(0, fit.bottom - fit.cap * (COVERED - 0.08) - objectTop)
}
