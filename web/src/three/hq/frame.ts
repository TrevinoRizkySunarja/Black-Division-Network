import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { DECKS, DEPARTMENTS, clamp01, deckLift, type DeptKey } from '../layout'
import { useStage } from '../stageContext'
import type { HQState } from './state'

/**
 * What every part reads while drawing. All parts compute their look from this on each frame and keep nothing
 * between frames, so the same state always gives the same picture, forwards or backwards.
 */
export type HQFrame = {
  state: HQState
  hover: DeptKey | null
  /** seconds, for ambient loops only; stands still under reduced motion */
  time: number
  /** openness that counts: 0 without a focused tower */
  open: number
  lift: number[]
  /** 0..1 how far each tower steps back while another one is open */
  dim: number[]
}
export type FrameRef = RefObject<HQFrame>

const AMBIENT_FPS = 30

export function useHQFrame(state: HQState): FrameRef {
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const { active, reducedMotion } = useStage()
  const ref = useRef<HQFrame>({
    state, hover: null, time: 0, open: 0, lift: Array(DECKS).fill(0), dim: Array(DEPARTMENTS.length).fill(0),
  })

  useLayoutEffect(() => {
    ref.current.state = state
    invalidate()
  }, [state, invalidate])

  // Rain, breathing lights and moving data need frames of their own, at half speed to spare the battery.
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

  // Shadows only change when a tower opens or the light moves.
  useEffect(() => {
    const { shadowMap } = gl
    shadowMap.autoUpdate = false
    shadowMap.needsUpdate = true
    return () => { shadowMap.autoUpdate = true }
  }, [gl])
  const shadowKey = useRef('')

  useFrame((_, delta) => {
    const f = ref.current
    if (!reducedMotion) f.time += Math.min(delta, 0.1)
    const { focus, openness, dawn } = f.state
    f.open = focus ? clamp01(openness) : 0
    for (let d = 0; d < DECKS; d++) f.lift[d] = deckLift(f.open, d)
    DEPARTMENTS.forEach(({ key }, i) => { f.dim[i] = focus && key !== focus ? f.open : 0 })
    const key = `${focus}|${f.open.toFixed(4)}|${dawn.toFixed(4)}`
    if (key !== shadowKey.current) {
      shadowKey.current = key
      gl.shadowMap.needsUpdate = true
    }
  }, -2)

  return ref
}
