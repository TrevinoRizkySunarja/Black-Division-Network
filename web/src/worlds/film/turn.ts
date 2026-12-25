const TURN = Math.PI * 2
const damp = (a: number, b: number, lambda: number, dt: number) => b + (a - b) * Math.exp(-lambda * dt)

/**
 * The visitor's own hand on the object: drag or swipe turns it, letting go keeps some speed, and after a while it
 * comes back to the pose of the film. The pointer also makes it lean. Pure numbers, no DOM.
 */
export function createTurn() {
  let goal = 0
  let yaw = 0
  let pitch = 0
  let pitchGoal = 0
  let speed = 0
  let held = false
  let lastX = 0
  let lastY = 0
  let px = 0
  let py = 0
  let leanX = 0
  let leanY = 0
  return {
    get yaw() { return yaw },
    get pitch() { return pitch },
    get leanX() { return leanX },
    get leanY() { return leanY },
    get held() { return held },
    get resting() {
      const rest = Math.abs(yaw - Math.round(yaw / TURN) * TURN) + Math.abs(pitch) + Math.abs(speed) * 0.1
      return !held && rest < 0.02
    },
    /** x and y in pixels */
    grab(x: number, y: number) {
      held = true
      speed = 0
      goal = yaw
      lastX = x
      lastY = y
    },
    /** `width` of the window: one full swipe across it is about a full turn, on a phone and on a wide screen. */
    move(x: number, y: number, width: number) {
      if (!held) return
      goal += ((x - lastX) / Math.min(width, 1200)) * TURN
      pitchGoal = Math.max(-0.6, Math.min(0.6, pitchGoal + ((y - lastY) / Math.min(width, 1200)) * 2))
      lastX = x
      lastY = y
    },
    release() { held = false },
    /** the pointer, -1..1 from the middle of the window; y up */
    point(x: number, y: number) {
      px = Math.max(-1, Math.min(1, x))
      py = Math.max(-1, Math.min(1, y))
    },
    step(dt: number) {
      leanX = damp(leanX, px, 3.2, dt)
      leanY = damp(leanY, py, 3.2, dt)
      if (held) {
        const next = damp(yaw, goal, 24, dt)
        speed = damp(speed, (next - yaw) / Math.max(dt, 1e-4), 12, dt)
        yaw = next
      } else {
        // glide, then a soft spring to the nearest whole turn: the same picture as untouched
        yaw += speed * dt
        speed = damp(speed, 0, 2.6, dt)
        const home = Math.round(yaw / TURN) * TURN
        yaw = damp(yaw, home, 1.5 / (1 + Math.abs(speed) * 1.5), dt)
        pitchGoal = damp(pitchGoal, 0, 2, dt)
      }
      pitch = damp(pitch, pitchGoal, 10, dt)
    },
  }
}
export type Turn = ReturnType<typeof createTurn>
