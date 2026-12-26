import { describe, expect, it } from 'vitest'
import { WORLDS } from '../worlds'
import { COVERS, ROOM, coverCamera, usesPhone } from './cover'

describe('the shot of the cover', () => {
  it('has a camera for the wide and the upright picture of every world', () => {
    for (const { key } of WORLDS) {
      for (const [w, h] of [[1850, 915], [390, 844]]) {
        const c = coverCamera(key, w, h)
        expect(c.fov).toBeGreaterThan(8)
        expect(c.fov).toBeLessThan(45)
        expect([...c.position, ...c.target, ...c.shift].every(Number.isFinite)).toBe(true)
      }
      expect(COVERS[key].wide.position[2], key).toBeGreaterThan(0) // in front of the object
    }
  })

  it('shows the picture as it is on a 16:9 window, and crops like object-fit: cover elsewhere', () => {
    const plain = coverCamera('chatbots', 1920, 1080)
    expect(plain.shift[0]).toBeCloseTo(0.15, 6)
    const tan = (fov: number) => Math.tan((fov * Math.PI) / 360)
    expect(tan(plain.fov)).toBeCloseTo((18 / 62) * (1080 / 1920), 6)
    // wider: the same width of the picture, less of its height
    const wide = coverCamera('chatbots', 2560, 1080)
    expect(tan(wide.fov) * (2560 / 1080)).toBeCloseTo(18 / 62, 6)
    expect(wide.shift[0]).toBeCloseTo(0.15, 6)
    // narrower: the full height, and the object moves further from the middle
    const narrow = coverCamera('chatbots', 1200, 900)
    expect(tan(narrow.fov)).toBeCloseTo(tan(plain.fov), 6)
    expect(narrow.shift[0]).toBeGreaterThan(0.15)
  })

  it('keeps the picture in place on a phone whose own bars make the window shorter', () => {
    const fold = coverCamera('ads', 390, 700)
    const tall = coverCamera('ads', 390, 700, 844)
    const place = (c: typeof fold, y: number, h: number) => ((0.5 + c.shift[1]) * h) + (y / Math.tan((c.fov * Math.PI) / 360)) * (h / 2)
    for (const y of [0, 0.1, -0.2]) expect(place(tall, y, 844)).toBeCloseTo(place(fold, y, 700), 6)
  })

  it('follows the picture when it is drawn a little larger than the window', () => {
    const place = (c: ReturnType<typeof coverCamera>, y: number) => c.shift[0] + y / Math.tan((c.fov * Math.PI) / 360)
    for (const y of [0, 0.1, -0.2]) expect(place(coverCamera('ads', 1440, 900, 900, ROOM), y)).toBeCloseTo(place(coverCamera('ads', 1440, 900), y) * ROOM, 6)
  })

  it('uses the upright picture only on a phone held upright', () => {
    expect(usesPhone(390, 844)).toBe(true)
    expect(usesPhone(844, 390)).toBe(false)
    expect(usesPhone(768, 1024)).toBe(false)
    // on a phone the object stands above the middle
    expect(coverCamera('ads', 390, 844).shift[1]).toBeLessThan(0)
  })
})
