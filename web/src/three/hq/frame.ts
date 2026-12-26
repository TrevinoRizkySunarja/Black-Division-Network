import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { WORLDS } from '../../worlds/worlds'
import { DECKS, DEPARTMENTS, clamp01, deckLift, ramp, towerPosition, type DeptKey } from '../layout'
import { MAT, STATUS } from '../materials'
import { useStage } from '../stageContext'
import { BASE_QUALITY, deviceTier } from './quality'
import { drawDetail } from './detail'
import { towerStatus, type HQState } from './state'
import { createWorld, type World } from './world'

/**
 * What every part reads while drawing. All parts compute their look from this on each frame and keep nothing
 * between frames, so the same state always gives the same picture, forwards or backwards.
 */
export type HQFrame = {
  state: HQState
  hover: DeptKey | null
  /** seconds, for ambient loops only; stands still under reduced motion */
  time: number
  /** openness that counts: 0 without a focused module */
  open: number
  lift: number[]
  /** 0..1 how far each module steps back while another one is open */
  dim: number[]
  /** tier of the film, index in BASE_QUALITY */
  quality: number
  /** the clock runs: water and air move from frame to frame */
  ambient: boolean
}
export type FrameRef = RefObject<HQFrame>

const AMBIENT_FPS = 30
/** seconds the base takes to come out of the dark after its model arrived */
const ARRIVAL = 1.8

export function useHQFrame(state: HQState): { frame: FrameRef; world: World } {
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const { active, reducedMotion } = useStage()
  const world = useMemo(createWorld, [])
  // drawn in the effect that also throws it away: React runs both twice while developing
  useLayoutEffect(() => {
    let gone = false
    world.surfaces = drawDetail(gl, world.detail, () => gone)
    return () => { gone = true; world.dispose() }
  }, [world, gl])
  const own = useMemo(deviceTier, [])
  const ref = useRef<HQFrame>({
    state, hover: null, time: 0, open: 0, lift: Array(DECKS).fill(0), dim: Array(DEPARTMENTS.length).fill(0),
    quality: own, ambient: !reducedMotion,
  })

  useLayoutEffect(() => {
    ref.current.state = state
    invalidate()
  }, [state, invalidate])

  // Water, fog and moving data need frames of their own, at half speed to spare the battery.
  useEffect(() => {
    if (!active || reducedMotion) return
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < 1000 / AMBIENT_FPS - 4) return
      last = now
      invalidate()
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, reducedMotion, invalidate])

  // Shadows only change when a module opens, the light moves or the model arrives.
  useEffect(() => {
    const { shadowMap } = gl
    shadowMap.autoUpdate = false
    shadowMap.needsUpdate = true
    return () => { shadowMap.autoUpdate = true }
  }, [gl])
  const shadowKey = useRef('')

  useFrame((_, delta) => {
    const f = ref.current
    const u = world.uniforms
    f.ambient = !reducedMotion
    f.quality = Math.min(BASE_QUALITY.length - 1, Math.max(0, f.state.quality ?? own))
    const dt = Math.min(delta, 0.1)
    if (!reducedMotion) f.time += dt
    if (world.awake && u.uWake.value < 1) {
      u.uWake.value = reducedMotion ? 1 : Math.min(1, u.uWake.value + dt / 0.6)
      invalidate()
    }
    if (world.awake && world.arrived && u.uArrive.value < 1) {
      u.uArrive.value = reducedMotion ? 1 : Math.min(1, u.uArrive.value + Math.min(delta, 0.4) / ARRIVAL)
      invalidate()
    }
    const { focus, openness, dawn, coreFlow } = f.state
    f.open = focus ? clamp01(openness) : 0
    for (let d = 0; d < DECKS; d++) f.lift[d] = deckLift(f.open, d)
    DEPARTMENTS.forEach(({ key }, i) => { f.dim[i] = focus && key !== focus ? f.open : 0 })
    const key = `${focus}|${f.open.toFixed(4)}|${dawn.toFixed(4)}|${world.arrived}|${world.awake}|${f.quality}`
    if (key !== shadowKey.current) {
      shadowKey.current = key
      gl.shadowMap.needsUpdate = true
    }
    tell(world, f, dawn, coreFlow)
  }, -2)

  return { frame: ref, world }
}

/** Puts the state into the values the shaders read. */
function tell({ uniforms: u }: World, f: HQFrame, dawn: number, coreFlow: number) {
  const { state, time } = f
  u.uTime.value = time
  u.uDawn.value = ramp(0, 1, dawn)
  u.uFocus.value = state.focus ? DEPARTMENTS.findIndex((d) => d.key === state.focus) : -1
  u.uLift.value = f.lift
  u.uDim.value = f.dim
  u.uOpen.value = f.open
  u.uPulse.value = state.pulse ? DEPARTMENTS.findIndex((d) => d.key === state.pulse) : -1
  // no light hangs in the air before the thing that gives it is there
  const there = ramp(0, 0.8, u.uArrive.value)
  u.uCore.value = there * (0.25 + 0.75 * ramp(0.25, 1, coreFlow))
  u.uLamp.value = there * (1 - 0.55 * ramp(0.35, 1, dawn)) * (1 - 0.45 * f.open)
  u.uBasin.value = there * (1 - 0.5 * ramp(0.35, 1, dawn))
  if (state.focus) u.uCentre.value.set(...towerPosition(state.focus))
  const breathe = 1 + 0.13 * Math.sin((time * Math.PI * 2) / 2.4)
  const pulse = 0.5 + 0.5 * Math.sin((time * Math.PI * 2) / 1.6)
  DEPARTMENTS.forEach(({ key }, i) => {
    const shut = state.shut?.[key] ?? false
    u.uActive.value[i] = shut ? 0 : there * clamp01(state.activation[key] ?? 0)
    u.uTrim.value[i] = state.focus === key ? MAT.trim.focus : f.hover === key ? MAT.trim.hover : 0
    u.uPending.value[i] = (state.pending?.[key] ?? 0) > 0
      ? MAT.pending.low + (MAT.pending.high - MAT.pending.low) * pulse
      : 0
    const status = towerStatus(state.agents?.[key])
    // without power a strip still shows a trace of its paint
    if (shut) u.uStrip.value[i].set(STATUS.off.color).multiplyScalar(6 * there)
    else if (state.colours) u.uStrip.value[i].set(WORLDS[i].accent).multiplyScalar(3.2)
    else {
      u.uStrip.value[i]
        .set(STATUS[status].color)
        .multiplyScalar(STATUS[status].strip * (status === 'running' ? breathe : 1))
    }
    u.uHatch.value[i] = status === 'off' && !state.colours ? 1 : 0
  })
}
