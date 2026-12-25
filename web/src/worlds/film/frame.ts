import { clamp01 } from './curve'
import type { Camera } from './timeline'

/** A tall screen gets its own composition: stacked letters, a standing ring, text under the object. */
export const isTall = (aspect: number) => aspect < 0.9

/** What the camera sees at `behind` units behind its target. */
export function viewAt(camera: Camera, aspect: number, behind: number): { width: number; height: number } {
  const d = Math.hypot(...camera.position.map((v, i) => v - camera.target[i])) + behind
  const height = 2 * d * Math.tan((camera.fov * Math.PI) / 360)
  return { width: height * aspect, height }
}

/** Object width that must fit, with air around it. */
const ROOM = 2.32

/** The shots are composed for 16:9. Narrower screens step back until the object fits, and make room below it. */
export function frameWorld(camera: Camera, aspect: number): Camera {
  const { width, height } = viewAt(camera, aspect, 0)
  // while the camera dives into the object the frame may crop it
  const closing = clamp01((height - 2) / 2)
  const back = 1 + Math.max(0, ROOM / width - 1) * closing
  const narrow = clamp01((1.25 - aspect) / 0.5)
  const drop = (0.055 + 0.075 * narrow) * height * back * closing
  const [tx, ty, tz] = camera.target
  return {
    position: [
      tx + (camera.position[0] - tx) * back,
      ty + (camera.position[1] - ty) * back - drop,
      tz + (camera.position[2] - tz) * back,
    ],
    target: [tx, ty - drop, tz],
    fov: camera.fov,
  }
}
