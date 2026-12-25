import { describe, expect, it } from 'vitest'
import { frameWorld, isTall, viewAt } from './frame'
import { sceneAtUnit, startOf } from './timeline'

const shot = sceneAtUnit(startOf('chatbots') + 0.34).layer.camera
const dist = (c: typeof shot) => Math.hypot(...c.position.map((v, i) => v - c.target[i]))

describe('framing', () => {
  it('leaves the composed shot alone on a wide screen, also a very wide one', () => {
    for (const aspect of [16 / 9, 1.6, 2560 / 1080]) expect(dist(frameWorld(shot, aspect))).toBeCloseTo(dist(shot), 5)
  })

  it('keeps the whole object in view on every phone, with a margin', () => {
    for (const aspect of [390 / 844, 360 / 640, 320 / 568, 412 / 915, 768 / 1024]) {
      const { width } = viewAt(frameWorld(shot, aspect), aspect, 0)
      expect(width).toBeGreaterThan(2.15)
    }
  })

  it('moves the object up on a tall screen, so the text has the lower part', () => {
    const c = frameWorld(shot, 390 / 844)
    const { height } = viewAt(c, 390 / 844, 0)
    // where the middle of the object lands, 0 = top of the screen
    const from = 0.5 - (0 - c.target[1]) / height
    expect(from).toBeGreaterThan(0.3)
    expect(from).toBeLessThan(0.44)
  })

  it('calls phones and upright tablets tall, and a phone on its side wide', () => {
    expect(isTall(390 / 844)).toBe(true)
    expect(isTall(768 / 1024)).toBe(true)
    expect(isTall(844 / 390)).toBe(false)
    expect(isTall(1)).toBe(false)
  })
})
