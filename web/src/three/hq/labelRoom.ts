import { ramp } from '../layout'

/** A label on screen in CSS pixels; `distance` is how far it stands from the camera, 0 for one in focus. */
export type LabelBox = { x: number; y: number; halfWidth: number; halfHeight: number; distance: number; opacity: number }

/**
 * How much of each label may show, 0..1, so that names never lie across each other: the nearest one stays. It
 * looks only at where the labels are now and every step is a fade, so nothing flickers and rewinding is exact.
 */
export function labelRoom(labels: LabelBox[]): number[] {
  return labels.map((a, i) => {
    let room = 1
    if (a.opacity <= 0) return room
    labels.forEach((b, k) => {
      if (k === i || b.opacity <= 0) return
      const gapX = Math.abs(a.x - b.x) - a.halfWidth - b.halfWidth
      const gapY = Math.abs(a.y - b.y) - a.halfHeight - b.halfHeight
      if (gapX >= 18 || gapY >= 8) return
      const touching = (1 - ramp(4, 18, gapX)) * (1 - ramp(0, 8, gapY))
      room *= 1 - touching * ramp(-0.5, 0.5, a.distance - b.distance) * ramp(0, 0.3, b.opacity)
    })
    return room
  })
}
