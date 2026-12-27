import { useEffect, useRef, type RefObject } from 'react'
import { TIERS, createGovernor, firstTier } from '../../worlds/film/quality'
import type { Timeline } from '../core/timeline'
import type { Play } from '../core/types'
import type { CandleScene, Room, View } from '../scene/CandleScene'

/** Only one stage on a page may hold a WebGL context: a new one sends the old one away. */
let holder: (() => void) | null = null

type Props = {
  play: Play
  line: Timeline
  /** the element whose place is free for the chart; the canvas can be larger */
  view: RefObject<HTMLElement | null>
  /** false: the last picture stays and nothing is worked out */
  running: boolean
  /** Asked for every frame, with the seconds since the last one. */
  tell: (seconds: number) => { t: number; view: View; air: number }
  /** After every frame, for the words that stand on the picture. */
  drawn: (scene: CandleScene) => void
  onReady: () => void
  onFail: () => void
}

export function Stage3D({ play, line, view, running, tell, drawn, onReady, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<CandleScene | null>(null)
  const now = useRef({ play, line, running, tell, drawn, onReady, onFail })
  const wake = useRef(() => {})
  useEffect(() => { now.current = { play, line, running, tell, drawn, onReady, onFail }; wake.current() })

  useEffect(() => {
    const box = host.current!
    // a canvas whose context was given back cannot be used again, so every visit gets a new one
    const canvas = document.createElement('canvas')
    let stop = false
    let frame = 0
    let last = 0
    let watch: ResizeObserver | null = null
    const leave = () => {
      if (stop) return
      stop = true
      cancelAnimationFrame(frame)
      watch?.disconnect()
      document.removeEventListener('visibilitychange', wake.current)
      wake.current = () => {}
      scene.current?.dispose()
      scene.current = null
      canvas.remove()
      if (holder === leave) holder = null
    }
    const fail = () => { if (!stop) { leave(); now.current.onFail() } }

    void import('../scene/CandleScene').then(async ({ CandleScene }) => {
      if (stop) return
      // whoever had the stage is told that it is over, and goes on as a drawing
      holder?.()
      holder = leave
      const device = navigator as Navigator & { deviceMemory?: number }
      const forced = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('tier') : null
      const governor = createGovernor(forced ? Number(forced) : firstTier({ coarse: window.matchMedia('(pointer: coarse)').matches, cores: device.hardwareConcurrency ?? 8, memory: device.deviceMemory ?? 8 }))
      const s = new CandleScene(canvas)
      scene.current = s
      s.setTier(TIERS[governor.tier])
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail() })
      const fit = () => {
        const all = box.getBoundingClientRect()
        const free = view.current?.getBoundingClientRect() ?? all
        // on a small screen the prices on the right need a strip of their own
        const room: Room = { left: Math.max(0, free.left - all.left), top: Math.max(0, free.top - all.top), right: Math.max(0, all.right - free.right) + (free.width < 720 ? 62 : 0), bottom: Math.max(0, all.bottom - free.bottom) }
        s.resize(box.clientWidth, box.clientHeight, room, window.devicePixelRatio || 1)
      }
      let shown: Play | null = null
      const draw = (seconds: number) => {
        const { play, line, tell, drawn } = now.current
        if (shown !== play || s.line !== line) { s.show(play, line); shown = play }
        const { t, view, air } = tell(seconds)
        s.draw(t, view, air)
        drawn(s)
      }
      const tick = (time: number) => {
        frame = 0
        if (stop || !now.current.running || document.visibilityState === 'hidden') return
        const passed = last ? time - last : 16
        last = time
        draw(Math.min(0.1, passed / 1000))
        if (!forced && governor.frame(passed)) s.setTier(TIERS[governor.tier])
        if (!forced && governor.hopeless) { fail(); return }
        frame = requestAnimationFrame(tick)
      }
      wake.current = () => { if (!frame && !stop && now.current.running) { last = 0; frame = requestAnimationFrame(tick) } }
      document.addEventListener('visibilitychange', wake.current)
      fit()
      draw(0)
      await s.warm()
      if (stop) return
      box.append(canvas)
      watch = new ResizeObserver(() => { fit(); draw(0) })
      watch.observe(box)
      if (view.current) watch.observe(view.current)
      draw(0)
      now.current.onReady()
      wake.current()
      if (import.meta.env.DEV) Object.assign(window, { candleStage: s })
    }).catch(fail)
    return leave
  }, [view])

  return <div ref={host} className="cs-canvas" aria-hidden="true" />
}
