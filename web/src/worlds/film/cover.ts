import type { WorldKey } from '../worlds'
import type { Vec3 } from './timeline'

/**
 * Where the camera stands in the picture at the top of a world's page (web/public/worlds/<key>/cover*.webp). The film
 * goes to exactly this shot when a world is entered, so the picture can take over from the object without a jump.
 * The numbers are those of studio/<key>.py, turned from Blender's axes (z up) to those of the film (y up).
 */
export type CoverShot = { position: Vec3; target: Vec3; lens: number; /** the lens moved sideways or up, in widths of the sensor */ shift: [number, number] }
/** hero.glb is centred and made to fit a sphere of 1; this puts it back at the size and place it has in the picture. `bust` turns only the head. */
export type CoverPose = { turn: number; move: Vec3; scale: number; /** height next to width; the landscape of the picture is flatter */ tall: number; open: number; bust?: number }
type Cover = { wide: CoverShot; tall: CoverShot; pose: CoverPose }

const blender = (x: number, y: number, z: number): Vec3 => [x, z, -y]
const shot = (at: Vec3, target: Vec3, lens: number, x: number, y: number): CoverShot => ({ position: blender(...at), target: blender(...target), lens, shift: [x, y] })
const pose = (o: Partial<CoverPose> = {}): CoverPose => ({ turn: 0, move: [0, 0, 0], scale: 1, tall: 1, open: 0, ...o })
const deg = Math.PI / 180

export const COVERS: Record<WorldKey, Cover> = {
  chatbots: { wide: shot([-2.5, -6.6, 0.8], [0.05, 0, -0.05], 62, -0.15, 0), tall: shot([-2.3, -7.4, 0.9], [0, 0, -0.05], 60, 0, -0.13), pose: pose({ scale: 1.3765, move: blender(0.0156, 0, -0.1354) }) },
  software: { wide: shot([-4.9, -6.2, 2.3], [0.3, 0.1, 0.1], 58, -0.13, 0), tall: shot([-5.2, -7.2, 2.5], [0.25, 0.1, 0.1], 60, 0, -0.13), pose: pose({ scale: 1.6327, move: blender(0.1743, -0.282, -0.015), open: 0.55 }) },
  growth: { wide: shot([-2, -6.6, 1.3], [0, 0, 0], 60, -0.2, 0), tall: shot([-2.4, -7.6, 1.5], [0, 0, 0], 60, 0, -0.13), pose: pose({ scale: 1.6315, move: blender(-0.0617, -0.088, 0.0322) }) },
  admin: { wide: shot([-3.3, -7.2, 2.1], [0.1, 0.1, -0.32], 54, -0.16, 0), tall: shot([-2.9, -6.9, 1.9], [0.05, 0.2, -0.15], 58, 0, -0.12), pose: pose({ scale: 1.9102, move: blender(0.0172, 0.3829, -0.2207) }) },
  ads: { wide: shot([0.5, -6.7, 0.35], [0, 0, 0], 62, -0.16, 0), tall: shot([0.3, -7.4, 0.4], [0.08, 0, -0.02], 62, 0, -0.13), pose: pose({ scale: 1.1943, turn: -18 * deg, move: blender(0.0597, -0.089, 0.0209) }) },
  faceless: { wide: shot([-2.6, -7.8, 0.6], [0, 0.1, -0.03], 60, -0.17, 0), tall: shot([-2.2, -7.9, 0.6], [0, 0.1, -0.03], 60, 0, -0.13), pose: pose({ scale: 1.4487, move: blender(-0.0329, 0.0239, 0.02), bust: -52 * deg }) },
  data: { wide: shot([-2.6, -6.4, 1.75], [0.1, 0.1, -0.38], 60, -0.17, 0), tall: shot([-2.6, -7.6, 2.6], [0.1, 0.1, -0.3], 58, 0, -0.12), pose: pose({ scale: 2.517, tall: 0.5, move: blender(0.1741, -0.0233, -0.422) }) },
  books: { wide: shot([-3, -9, 3.3], [0.2, 0, 0.6], 62, -0.15, 0), tall: shot([-2, -9.2, 3], [0.25, 0, 0.55], 62, 0, -0.13), pose: pose({ scale: 1.3647, move: blender(0, -0.2814, 0.2279) }) },
  trading: { wide: shot([-1.9, -7.2, 1.05], [0.35, 0.3, -0.25], 52, -0.17, 0), tall: shot([-1.9, -8, 1.15], [0.38, 0.3, -0.28], 50, 0, -0.13), pose: pose({ scale: 1.72, move: blender(0, -0.13, 0) }) },
}

const WIDE = 1920 / 1080
const TALL = 1080 / 1620
/** The same question as the <source> in WorldPage. */
export const PHONE = '(max-width: 767px) and (orientation: portrait)'
/** With a mouse the picture at the top of a page follows it a little, so there it is drawn slightly larger than the window. */
export const MOUSE = '(hover: hover) and (pointer: fine) and (min-width: 768px)'
export const ROOM = 1.03
export const roomNow = () => (typeof window.matchMedia === 'function' && window.matchMedia(MOUSE).matches ? ROOM : 1)
export const usesPhone = (width: number, height: number) => width <= 767 && height >= width

/** The cover's camera for a window that shows the picture with object-fit: cover. `shift` is in shares of the window: x to
 * the right, y down. With `canvas` the picture fills only the upper `height` pixels of a taller canvas; with `room` it is
 * that much larger than the window, around the same middle. */
export function coverCamera(key: WorldKey, width: number, height: number, canvas = height, room = 1): { position: Vec3; target: Vec3; fov: number; shift: [number, number] } {
  const phone = usesPhone(width, height)
  const { position, target, lens, shift } = COVERS[key][phone ? 'tall' : 'wide']
  const aspect = width / height
  const image = phone ? TALL : WIDE
  // the sensor (36 mm) lies along the longest side of the picture
  const half = 18 / lens / (phone ? 1 : image)
  // how much of the picture's height and width the window shows
  const seenY = aspect > image ? image / aspect : 1
  const seenX = aspect > image ? 1 : aspect / image
  const longest = phone ? { x: 1 / image, y: 1 } : { x: 1, y: image }
  const taller = canvas / height
  return {
    position, target,
    fov: (2 * Math.atan((half * seenY * taller) / room)) / deg,
    shift: [(-shift[0] * longest.x * room) / seenX, ((shift[1] * longest.y * room) / seenY - (taller - 1) / 2) / taller],
  }
}
