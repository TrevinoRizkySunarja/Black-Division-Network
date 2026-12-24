import { describe, expect, it } from 'vitest'
import { labelRoom, type LabelBox } from './labelRoom'

const label = (x: number, y: number, distance: number, opacity = 1): LabelBox => ({ x, y, halfWidth: 30, halfHeight: 8, distance, opacity })

describe('labelRoom', () => {
  it('leaves labels that stand clear of each other alone', () => {
    expect(labelRoom([label(100, 100, 10), label(200, 100, 12), label(100, 140, 14)])).toEqual([1, 1, 1])
  })

  it('of two that collide only the nearest stays', () => {
    expect(labelRoom([label(100, 100, 14), label(130, 104, 10)])).toEqual([0, 1])
  })

  it('an invisible label takes no room, and one in focus never gives way', () => {
    expect(labelRoom([label(100, 100, 14), label(130, 104, 10, 0)])).toEqual([1, 1])
    expect(labelRoom([label(100, 100, 0), label(130, 104, 10)])).toEqual([1, 0])
  })

  it('fades: neither sliding together nor changing places makes a label jump', () => {
    const sweep = (at: (t: number) => LabelBox[]) => {
      let before = labelRoom(at(0))
      for (let i = 1; i <= 400; i++) {
        const now = labelRoom(at(i / 400))
        now.forEach((v, k) => expect(Math.abs(v - before[k])).toBeLessThan(0.05))
        before = now
      }
    }
    sweep((t) => [label(100, 100, 14), label(220 - 120 * t, 100, 10)])
    sweep((t) => [label(100, 100, 10 + 4 * t), label(130, 100, 14 - 4 * t)])
  })
})
