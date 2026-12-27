import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { chooseMotion, useReducedMotion } from '../three/motion'
import { supportsWebGL } from '../three/webgl'
import { ROLES } from '../worlds/worlds'
import { DOWN, LINES, TINT, UP } from './core/colours'
import { priceOf } from './core/format'
import { judge, type Verdict } from './core/judge'
import { labelShow, labelsOf, type Label } from './core/labels'
import { layoutOf, nearest, quizWindow, roundLevels, spread, type Point } from './core/layout'
import { choices, loadPlays, type Choice } from './core/plays'
import { momentAt, saidAt, timelineOf } from './core/timeline'
import type { Play } from './core/types'
import { DISCLAIMER, candleWords, wordsOf } from './core/words'
import { drawingOf, scoutPoint } from './core/drawing'
import type { CandleScene } from './scene/CandleScene'
import { DrawnChart } from './ui/DrawnChart'
import { Stage3D } from './ui/Stage3D'
import { useNear } from './ui/useNear'
import { useSize } from './ui/useSize'
import './candle-stage.css'

export type CandleStageProps = {
  /** key of a strategy; leave it out and the visitor starts at the first */
  play?: string
  onPlay?: (key: string) => void
  /** no title of its own, for inside another page */
  compact?: boolean
  /** starts when it comes into view, only when motion is allowed */
  autoplay?: boolean
  /** always the drawing: for a preview that may not move */
  still?: boolean
}
type Spot = { x: number; y: number }
/** What both pictures can tell about places on them, in pixels of the whole picture. */
type Picture = { scout: (role: string) => Spot | null; plane: (key: 'entry' | 'stop' | 'target') => Spot | null; top: (i: number) => Spot; level: (price: number) => Spot }

/**
 * A strategy, checked by the five scouts on real prices of the past: every condition is ticked off, an arrow points at
 * the place, then the plan, how it went on and what was left after costs. In 3D, or as a drawing with the same steps.
 */
export default function CandleStage({ play: wanted, onPlay, compact, autoplay, still }: CandleStageProps) {
  const root = useRef<HTMLElement>(null)
  const { near, seen } = useNear(root)
  const [list, setList] = useState<Choice[] | null>(null)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    if (!near || list) return
    let here = true
    loadPlays().then((plays) => { if (here) setList(choices(plays)) }, () => { if (here) setLost(true) })
    return () => { here = false }
  }, [near, list])

  const [own, setOwn] = useState<string | undefined>(wanted)
  const [side, setSide] = useState<'win' | 'loss'>('win')
  // the page around it may choose another rule
  const [asked, setAsked] = useState(wanted)
  if (asked !== wanted) { setAsked(wanted); setOwn(wanted) }
  const choice = list?.find((c) => c.key === own) ?? list?.[0]
  const play = choice && (choice[side] ?? choice.win ?? choice.loss)
  const choose = (key: string) => { setOwn(key); onPlay?.(key) }

  const title = useId()
  return (
    <section ref={root} className="cs" data-compact={compact || undefined} aria-labelledby={title} style={{ '--cs-up': UP, '--cs-down': DOWN } as CSSProperties}>
      {play && list
        ? (
          <Show
            key={`${play.key} ${play.outcome}`} titleId={title} play={play} list={list} side={side} seen={seen} near={near}
            compact={!!compact} autoplay={!!autoplay} still={!!still} choose={choose} turn={setSide}
          />
        )
        : (
          <div className="cs-in">
            <div className="cs-panel"><Title id={title} compact={!!compact} /><p className="cs-wait" role="status">{lost ? 'De koersen konden niet worden geladen. Ververs de pagina om het nog eens te proberen.' : 'De koersen worden opgehaald.'}</p></div>
            <div className="cs-view" />
          </div>
        )}
    </section>
  )
}

const Title = ({ id, compact }: { id: string; compact: boolean }) => (
  <>
    <h2 id={id} className={compact ? 'sr-only' : 'cs-title bd-display'}>Vijf verkenners, één regel</h2>
    {!compact && <p className="cs-lead">Ze lopen een handelsregel na op echte koersen van vroeger en wijzen aan waar het om gaat. Ook als het misging.</p>}
  </>
)

type ShowProps = {
  titleId: string; play: Play; list: Choice[]; side: 'win' | 'loss'; seen: boolean; near: boolean
  compact: boolean; autoplay: boolean; still: boolean; choose: (key: string) => void; turn: (side: 'win' | 'loss') => void
}
type Quiz = null | { guess: number; verdict: Verdict } | 'ask'

/** One example, from its first candle to its outcome. A new example gets a new one of these. */
function Show({ titleId, play, list, side, seen, near, compact, autoplay, still, choose, turn }: ShowProps) {
  const calm = useReducedMotion()
  const [webgl, setWebgl] = useState(supportsWebGL)
  const [ready, setReady] = useState(false)
  const moving = webgl && !calm && !still
  const line = useMemo(() => timelineOf(play), [play])
  const place = useMemo(() => layoutOf(play), [play])
  const levels = useMemo(() => roundLevels(place.low, place.high), [place])

  /** the clock: it lives outside React, because it changes every frame */
  // a stage that does not start by itself opens on a complete picture
  const clock = useRef({ t: autoplay ? 0 : line.steps[0].rest, until: null as number | null, air: 0 })
  const [playing, setPlaying] = useState(false)
  const [said, setSaid] = useState({ step: 0, ticks: 0, outcome: false })
  const [quiz, setQuiz] = useState<Quiz>(null)
  const [pick, setPick] = useState<number | null>(null)
  const [held, setHeld] = useState(false)
  const camera = useRef({ yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 })
  const scene = useRef<CandleScene | null>(null)

  const view = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const bars = useRef<HTMLOListElement>(null)
  const step = line.steps[said.step]
  const asking = quiz === 'ask'

  /* ------------------------------------------------------------ time */

  const say = useCallback((t: number) => {
    const now = saidAt(momentAt(play, line, t))
    const ticks = now.ticks.filter(Boolean).length
    setSaid((old) => (old.step === now.step && old.ticks === ticks && old.outcome === now.outcome ? old : { step: now.step, ticks, outcome: now.outcome }))
    line.steps.forEach((s, i) => (bars.current?.children[i] as HTMLElement | undefined)?.style.setProperty('--p', String(Math.min(1, Math.max(0, (t - s.start) / (s.end - s.start))))))
  }, [play, line])

  /** Go to a step. With motion it is played from its start until everything is in place; without, it stands there. */
  function go(to: number, back = false) {
    const s = line.steps[Math.min(line.steps.length - 1, Math.max(0, to))]
    if (asking) setQuiz(null)
    clock.current.until = s.rest
    clock.current.t = moving && !back ? s.start : s.rest
    setPlaying(moving && !back)
    say(clock.current.t)
  }
  function toggle() {
    if (playing) { setPlaying(false); return }
    if (asking) setQuiz(null)
    if (clock.current.t >= line.length - 0.05) clock.current.t = 0
    clock.current.until = null
    setPlaying(true)
  }

  // without motion every step is shown as it ends up
  useLayoutEffect(() => {
    if (moving) return
    const s = line.steps[momentAt(play, line, clock.current.t).step]
    clock.current.t = s.rest
    say(s.rest)
  }, [moving, play, line, say])

  // for looking at any moment while working on the stage, and for the frame meter
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { stageTest: { steps: line.steps, seek: (t: number) => { started.current = true; setPlaying(false); clock.current.t = t; say(t) } } })
  }, [line, say])

  const started = useRef(false)
  useEffect(() => {
    if (!autoplay || !moving || !ready || !seen || started.current) return
    started.current = true
    clock.current.until = null
    setPlaying(true)
  }, [autoplay, moving, ready, seen])

  const tell = (seconds: number) => {
    const c = clock.current
    c.air += seconds
    if (playing) {
      const stop = c.until ?? line.length
      c.t = Math.min(stop, c.t + seconds)
      if (c.t >= stop) setPlaying(false)
      say(c.t)
    }
    const k = 1 - Math.exp(-7 * seconds)
    const cam = camera.current
    cam.yaw += (cam.toYaw - cam.yaw) * k
    cam.pitch += (cam.toPitch - cam.pitch) * k
    return { t: c.t, air: c.air, view: { yaw: cam.yaw, pitch: cam.pitch, hover: pick, quiz: asking } }
  }

  /* ------------------------------------------------------------ the words on the picture */

  const labels = useMemo(() => (asking ? [] : labelsOf(play, line, said.step)), [asking, play, line, said.step])

  const write = useCallback((picture: Picture, moment = momentAt(play, line, clock.current.t)) => {
    const box = words.current
    const free = view.current
    if (!box || !free) return
    const all = box.getBoundingClientRect()
    const area = free.getBoundingClientRect()
    const edge = { left: area.left - all.left + 6, right: area.right - all.left - 6, top: area.top - all.top + 4, bottom: area.bottom - all.top - 4 }
    const put = (el: HTMLElement, x: number, y: number, show: number) => {
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
      el.style.opacity = String(show)
    }
    const planes: { el: HTMLElement; spot: Spot; show: number }[] = []
    for (const el of box.children as HTMLCollectionOf<HTMLElement>) {
      const w = el.offsetWidth
      const h = el.offsetHeight
      if (el.dataset.level) {
        const spot = picture.level(Number(el.dataset.level))
        put(el, edge.right - w, spot.y - h / 2, spot.y > edge.top + 10 && spot.y < edge.bottom - 10 ? 1 : 0)
        continue
      }
      if (el.dataset.card) {
        const spot = picture.top(Number(el.dataset.card))
        // above the candle where there is room, otherwise beside it, so the candle itself stays in sight
        const x = Math.min(edge.right - w, Math.max(edge.left, spot.x - w / 2))
        const beside = spot.x < (edge.left + edge.right) / 2 ? spot.x + 26 : spot.x - w - 26
        const y = spot.y - h - 14
        if (y >= edge.top) put(el, x, y, 1)
        else put(el, Math.min(edge.right - w, Math.max(edge.left, beside)), edge.top, 1)
        continue
      }
      const label = labels.find((l) => l.id === el.dataset.id)
      if (!label) continue
      const show = labelShow(label, line, moment)
      if ('plane' in label.at) {
        const spot = picture.plane(label.at.plane)
        if (spot) planes.push({ el, spot, show })
        else put(el, 0, 0, 0)
      } else if ('scout' in label.at) {
        const spot = picture.scout(label.at.scout)
        if (!spot) { put(el, 0, 0, 0); continue }
        const name = label.id.startsWith('name')
        // on a phone the five names do not fit side by side, so every other one hangs lower
        const low = name && edge.right - edge.left < 480 ? (labels.indexOf(label) % 2) * 17 : 0
        const y = name ? spot.y + 18 + low : spot.y - h - 26
        put(el, Math.min(edge.right - w, Math.max(edge.left, spot.x - w / 2)), Math.max(edge.top, y), show)
      }
    }
    if (planes.length) {
      const h = planes[0].el.offsetHeight
      const ys = spread(planes.map((p) => p.spot.y - h - 3), h + 2, edge.top, edge.bottom - h)
      planes.forEach((p, i) => put(p.el, Math.min(edge.right, p.spot.x) - p.el.offsetWidth, ys[i], p.show))
    }
  }, [labels, line, play])

  const drawn = (s: CandleScene) => {
    scene.current = s
    write({ scout: (role) => s.spotOf(role), plane: (key) => s.planeSpot(key), top: (i) => s.topOf(i), level: (p) => s.levelSpot(p) }, s.moment)
  }

  /* the drawing: same places, worked out once per step */
  const box = useSize(view, !moving)
  const moment = momentAt(play, line, clock.current.t)
  const flat = !moving && box ? drawingOf(play, line, moment, box, asking) : null
  useLayoutEffect(() => {
    if (!flat || !view.current || !words.current) return
    const all = words.current.getBoundingClientRect()
    const area = view.current.getBoundingClientRect()
    const at = (x: number, y: number): Spot => ({ x: x + area.left - all.left, y: y + area.top - all.top })
    const on = ([x, y]: Point | number[]) => at(flat.x(x), flat.y(y))
    const price = { entry: play.entry.price, stop: play.stop, target: play.target }
    write({
      scout: () => (step.kind === 'check' || step.kind === 'end' ? at(...scoutPoint(play, flat, line, moment)) : null),
      plane: (key) => (price[key] === null ? null : { ...on([0, Math.min(7.35, Math.max(-0.4, place.y(price[key]!)))]), x: area.right - all.left - 4 }),
      top: (i) => on([place.x(i), place.y(play.candles[i][2])]),
      level: (p) => on([0, place.y(p)]),
    }, moment)
  })

  /* ------------------------------------------------------------ hands */

  const choiceOf = quizWindow(play)
  const [least, most] = asking ? [choiceOf.a, choiceOf.b - 1] : [0, Math.max(0, Math.round(moment.shown) - 1)]

  const candleAt = (e: PointerEvent) => {
    const i = under(e)
    return i !== null && i >= least && i <= most ? i : null
  }
  const under = (e: PointerEvent) => {
    const area = view.current!.getBoundingClientRect()
    if (flat) {
      const xs = play.candles.map((_, i) => flat.x(place.x(i)))
      return nearest(xs, asking ? place.n : Math.round(moment.shown), e.clientX - area.left, 24)
    }
    const s = scene.current
    if (!s || !words.current) return null
    return nearest(s.xs, place.n, e.clientX - words.current.getBoundingClientRect().left, 24)
  }
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; far: boolean } | null>(null)
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, yaw: camera.current.toYaw, pitch: camera.current.toPitch, far: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) {
      if (e.pointerType === 'mouse' && !held) setPick(candleAt(e))
      return
    }
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (!d.far && Math.hypot(dx, dy) < 7) return
    d.far = true
    if (moving) aim(d.yaw - dx * 0.0045, d.pitch + (e.pointerType === 'mouse' ? dy * 0.003 : 0))
  }
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.far) return
    const i = candleAt(e)
    // a tap holds a candle, a tap on the same one or next to them lets go
    if (i === null || (held && i === pick)) { setHeld(false); if (e.pointerType !== 'mouse' || i === null) setPick(null) }
    else { setHeld(true); setPick(i) }
  }
  function aim(yaw: number, pitch: number) {
    camera.current.toYaw = Math.min(0.5, Math.max(-0.85, yaw))
    camera.current.toPitch = Math.min(0.7, Math.max(-0.09, pitch))
  }
  const keys = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowLeft: [-0.14, 0], ArrowRight: [0.14, 0], ArrowUp: [0, 0.09], ArrowDown: [0, -0.09] }
    const turnBy = by[e.key]
    if (e.key === 'Home') aim(0, 0)
    else if (turnBy && moving) aim(camera.current.toYaw + turnBy[0], camera.current.toPitch + turnBy[1])
    else return
    e.preventDefault()
  }

  /* ------------------------------------------------------------ do it yourself */

  function ask() {
    setPlaying(false)
    setQuiz('ask')
    setPick(null)
    setHeld(false)
    camera.current.toYaw = camera.current.toPitch = 0
  }
  function answer() {
    if (pick === null) return
    setQuiz({ guess: pick, verdict: judge(play, pick) })
    setHeld(false)
    setPick(null)
    // the scouts now look at the same candles, one condition after another
    const checks = line.steps.filter((s) => s.kind === 'check')
    const last = checks[checks.length - 1]
    clock.current.t = moving ? checks[0].start : last.rest
    clock.current.until = last.rest
    setPlaying(moving)
    say(clock.current.t)
  }

  const verdict = quiz && quiz !== 'ask' ? quiz : null
  const text = asking
    ? { title: 'Waar zegt de regel ja?', text: 'Wijs de candle aan waarop aan alle voorwaarden is voldaan. Daarna kijken de verkenners het na.' }
    : verdict && step.kind === 'check' ? verdict.verdict : wordsOf(play, step)
  const card = pick !== null && pick < play.candles.length ? candleWords(play, pick) : null
  const other = side === 'win' ? 'loss' : 'win'
  const next = list[(list.findIndex((c) => c.key === play.key) + 1) % list.length]
  const last = said.step === line.steps.length - 1

  return (
    <div className="cs-in" data-look={moving ? '3d' : 'drawn'} data-ready={!moving || ready || undefined} data-side={said.outcome && !asking ? play.outcome : undefined}>
      <div className="cs-panel">
        <Title id={titleId} compact={compact} />
        <div className="cs-choose">
          <label className="cs-rule">
            <span>Regel</span>
            <select value={play.key} onChange={(e) => choose(e.target.value)}>
              {list.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
          <fieldset className="cs-sides">
            <legend className="sr-only">Welk voorbeeld</legend>
            {(['win', 'loss'] as const).map((s) => (
              <label key={s} data-side={s}>
                <input type="radio" name={`${titleId}side`} checked={side === s} onChange={() => turn(s)} />
                <span>{s === 'win' ? 'Goed gegaan' : 'Fout gegaan'}</span>
              </label>
            ))}
          </fieldset>
        </div>

        <ol className="cs-checks" aria-label="Voorwaarden van de regel">
          {play.checks.map((c, i) => {
            const done = !asking && i < said.ticks
            const active = !asking && step.kind === 'check' && step.check === i
            const open = verdict?.verdict.missing.includes(i)
            return (
              <li key={i} data-done={done || undefined} data-active={active || undefined} style={{ '--tint': TINT[c.bot] } as CSSProperties}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" /><path d="M5.8 10.4 8.7 13.3 14.3 7.2" /></svg>
                <p>
                  <strong>{ROLES.find((r) => r.key === c.bot)!.name}</strong> {c.text}
                  {open && <em> Nog niet op jouw candle.</em>}
                  <span className="sr-only">{done ? ' Voldaan.' : ' Nog niet nagekeken.'}</span>
                </p>
              </li>
            )
          })}
        </ol>
      </div>

      <div
        ref={view} className="cs-view" tabIndex={0} role="group" data-asking={asking || undefined}
        aria-label={moving ? 'Het podium met de candles. Draai het met de pijltjestoetsen, Home zet het recht.' : 'De grafiek met de candles van dit voorbeeld.'}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }} onPointerLeave={() => { if (!held && !drag.current) setPick(null) }} onKeyDown={keys}
      >
        {moving && near && (
          <Stage3D play={play} line={line} view={view} running={seen} tell={tell} drawn={drawn} onReady={() => setReady(true)} onFail={() => { setReady(false); setWebgl(false) }} />
        )}
        {!moving && box && <DrawnChart play={play} line={line} moment={moment} box={box} hover={pick} quiz={asking} />}
        <div ref={words} className="cs-words" aria-hidden="true">
          {!asking && step.kind !== 'plan' && step.kind !== 'run' && step.kind !== 'end' && levels.map((p) => <span key={p} data-level={p} className="cs-level">{priceOf(p, play.market)}</span>)}
          {labels.map((l) => <Word key={l.id} label={l} />)}
          {card && (
            <div key="card" data-card={pick} className="cs-card" data-up={card.up || undefined}>
              <b>{card.when}</b>
              <dl>{card.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          )}
        </div>
      </div>

      <div className="cs-tell">
        <div className="cs-said" aria-live={playing ? 'off' : 'polite'} data-verdict={verdict && step.kind === 'check' ? verdict.verdict.kind : undefined}>
          <h3 className="bd-heading">{text.title}</h3>
          <p>{text.text}</p>
        </div>
        {asking && <button type="button" className="cs-button" disabled={pick === null} onClick={answer}>{pick === null ? 'Kies een candle' : 'Laat het nakijken'}</button>}
        {last && !asking && (
          <div className="cs-after">
            <button type="button" className="cs-button" onClick={() => turn(other)}>{other === 'loss' ? 'Nu de keer dat het fout ging' : 'Nu de keer dat het goed ging'}</button>
            <button type="button" className="cs-link" onClick={() => choose(next.key)}>Volgende regel: {next.name}</button>
          </div>
        )}
      </div>

      <div className="cs-foot">
        <ol ref={bars} className="cs-steps" aria-label="Stappen">
          {line.steps.map((s, i) => (
            <li key={i}><button type="button" aria-current={i === said.step && !asking ? 'step' : undefined} aria-label={`Stap ${i + 1} van ${line.steps.length}: ${s.kind === 'end' ? 'De uitkomst' : wordsOf(play, s).title}`} onClick={() => go(i)} /></li>
          ))}
        </ol>
        <div className="cs-controls">
          <div className="cs-buttons">
            <button type="button" className="cs-round" aria-label="Vorige stap" disabled={said.step === 0 && !asking} onClick={() => go(said.step - 1, true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" /></svg></button>
            {moving && (
              <button type="button" className="cs-round cs-play" aria-label={playing ? 'Pauze' : 'Afspelen'} onClick={toggle}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path className="cs-fill" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" /> : <path className="cs-fill" d="M8 4.8 19 12 8 19.2z" />}</svg>
              </button>
            )}
            <button type="button" className="cs-round" aria-label="Volgende stap" disabled={last && !asking} onClick={() => go(asking ? 0 : said.step + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" /></svg></button>
          </div>
          <label className="cs-finger">
            <span>Candle aanwijzen</span>
            <input
              type="range" min={least} max={most} value={Math.min(most, Math.max(least, pick ?? (asking ? least : most)))}
              aria-valuetext={card ? `${card.when}. ${card.rows.map((r) => r.join(' ')).join(', ')}` : 'Nog geen candle gekozen'}
              onChange={(e) => { setHeld(true); setPick(Number(e.target.value)) }}
            />
          </label>
          {asking
            ? <button type="button" className="cs-link" onClick={() => go(0)}>Terug naar de uitleg</button>
            : <button type="button" className="cs-button cs-try" onClick={ask}>{verdict ? 'Nog een keer zelf' : 'Doe het zelf'}</button>}
        </div>
        <p className="cs-small">
          <strong>{DISCLAIMER}</strong> {wordsOf(play, line.steps[0]).text.split('. ')[0]}.
          <span className="cs-legend">{play.lines.map((l, k) => <span key={l.name} style={{ '--c': LINES[k % LINES.length] } as CSSProperties}>{l.name}</span>)}</span>
          {calm && webgl && !still && <button type="button" className="cs-link" onClick={() => chooseMotion(true)}>Met beweging bekijken</button>}
        </p>
      </div>
    </div>
  )
}

const Word = ({ label }: { label: Label }) => (
  <span className="cs-word" data-id={label.id} data-tone={label.tone} style={{ '--tint': TINT[label.tone as keyof typeof TINT] } as CSSProperties}>
    <b>{label.title}</b>{label.text && ` ${label.text}`}
  </span>
)
