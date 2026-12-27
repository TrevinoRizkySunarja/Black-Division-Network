import { useEffect, useRef } from 'react'
import { Emblem } from '../../site/Emblem'
import { TIERS } from '../../worlds/film/quality'
import { choices, loadPlays } from '../core/plays'
import { timelineOf } from '../core/timeline'
import { DISCLAIMER } from '../core/words'
import { CandleScene } from '../scene/CandleScene'
import { CLOSING, FPS, LENGTH, shotAt, stageTime } from './script'
import './ad-film.css'

type Film = { fps: number; frames: number; seek: (frame: number) => Promise<void> }

/** Only while developing: /diensten/trading?adfilm shows the film; `&hold` lets tools/adfilm.mjs ask for one frame at a time. */
export default function AdFilm() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current!
    const canvas = document.createElement('canvas')
    el.prepend(canvas)
    let scene: CandleScene | null = null
    let frame = 0
    let stop = false
    void (async () => {
      const [plays] = await Promise.all([loadPlays(), document.fonts.ready])
      if (stop) return
      // the example that went wrong: an ad that only shows a win would promise something
      const rule = choices(plays).find((c) => c.key === 'ema_trend' && c.loss) ?? choices(plays).find((c) => c.loss)!
      const play = rule.loss!
      const line = timelineOf(play)
      const s = (scene = new CandleScene(canvas))
      s.setTier(TIERS[0])
      const [w, h] = [el.clientWidth, el.clientHeight]
      const tall = h > w
      s.resize(w, h, tall ? { left: 0, right: 0, top: h * 0.1, bottom: h * 0.38 } : { left: 0, right: 0, top: h * 0.03, bottom: h * 0.2 }, 1)
      s.show(play, line)
      const caption = el.querySelector<HTMLElement>('.af-caption')!
      const draw = (t: number) => {
        const shot = shotAt(t)
        s.draw(stageTime(line, t), { yaw: shot.yaw, pitch: shot.pitch, hover: null, quiz: false }, t)
        caption.textContent = shot.caption
        caption.style.opacity = String(shot.show)
        caption.style.transform = `translateY(${(1 - shot.show) * 14}px)`
        el.style.setProperty('--close', String(shot.close))
        el.style.setProperty('--fade', String(shot.fade))
      }
      draw(0)
      await s.warm()
      if (stop) return
      if (new URLSearchParams(window.location.search).has('hold')) {
        const film: Film = {
          fps: FPS, frames: LENGTH * FPS,
          // two frames of the browser: one to draw, one to be sure it is on the screen
          seek: (n) => { draw(n / FPS); s.finish(); return new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())) }) },
        }
        Object.assign(window, { adfilm: film })
        return
      }
      const start = performance.now()
      const tick = () => { draw(((performance.now() - start) / 1000) % LENGTH); frame = requestAnimationFrame(tick) }
      frame = requestAnimationFrame(tick)
    })()
    return () => { stop = true; cancelAnimationFrame(frame); scene?.dispose(); canvas.remove() }
  }, [])

  return (
    <div ref={root} className="af">
      <p className="af-caption bd-display" />
      <p className="af-small">{DISCLAIMER}</p>
      <div className="af-close">
        <Emblem className="af-mark" />
        <p className="af-brand">Black Division</p>
        <p className="af-title bd-display">{CLOSING.title}</p>
        <p className="af-text">{CLOSING.text}</p>
      </div>
      <div className="af-dark" />
    </div>
  )
}
