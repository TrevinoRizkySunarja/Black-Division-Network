import { GLYPHS } from './glyphs'

/** Dutch syllable breaks for a tall screen, where one line would leave no giant letters. */
const TALL: Record<string, string[]> = {
  ANTWOORD: ['ANT', 'WOORD'], BOUWEN: ['BOU', 'WEN'], VINDEN: ['VIN', 'DEN'], GEZIEN: ['GE', 'ZIEN'],
  INZICHT: ['IN', 'ZICHT'], UITGEVEN: ['UIT', 'GEVEN'], BEWIJS: ['BE', 'WIJS'], SAMEN: ['SA', 'MEN'],
}

export function wordLines(word: string, tall: boolean): string[] {
  if (tall) return TALL[word] ?? word.split(' ')
  // two words of the same weight stand on two lines; a short pair is one line
  return word.length > 9 ? word.split(' ') : [word.replace(' ', '')]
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

/** Letters are drawn a little taller than wide on a phone: more word in the same width. */
const STRETCH = { tall: 1.28, wide: 1.06 }
const LEADING = 0.11

/** Every line gets the full width, so short lines get big letters: a poster, not a paragraph. */
export function layoutWord(word: string, tall: boolean, width: number): { letters: Letter[]; height: number } {
  const set = GLYPHS[tall ? 'tall' : 'wide']
  const letters: Letter[] = []
  const lines = wordLines(word, tall)
  const words = word.split(' ')
  let y = 0
  let order = 0
  lines.forEach((text, line) => {
    // one line made of two short words keeps a gap between them
    const gapAfter = lines.length === 1 && words.length > 1 ? words[0].length - 1 : -1
    const gap = 0.32
    const units = [...text].reduce((sum, c) => sum + set[c][0] / 1000, 0) + (gapAfter >= 0 ? gap : 0)
    const scaleX = width / units
    const scaleY = scaleX * STRETCH[tall ? 'tall' : 'wide']
    y -= scaleY
    let x = -width / 2
    ;[...text].forEach((char, i) => {
      const advance = (set[char][0] / 1000 + (i === gapAfter ? gap : 0)) * scaleX
      letters.push({ char, line, order: order++, x, y, advance, scaleX, scaleY })
      x += advance
    })
    y -= LEADING * width * 0.35
  })
  const top = 0
  const bottom = y + LEADING * width * 0.35
  const middle = (top + bottom) / 2
  return { letters: letters.map((l) => ({ ...l, y: l.y - middle })), height: top - bottom }
}
