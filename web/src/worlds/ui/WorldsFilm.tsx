import { Component, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { useNavigationType } from 'react-router'
import { CONTENT } from '../content'
import type { Film } from '../film/store'
import {
  CITY_LENGTH, FILM_LENGTH, TOGETHER_LENGTH, WORLD_LENGTH, dockIndex, jumpTargets, progressOf, sceneAtUnit, startOf, type SceneId, type TextState,
} from '../film/timeline'
import { leaveAt, placeLeft } from '../film/visit'
import { usesPhone } from '../film/cover'
import { ROLES, WORLDS, isWorldKey, type World, type WorldKey } from '../worlds'
import { Dock } from './Dock'
import { comingFrom, onStage, prepare, rehearse } from './passage'
import { ROLE_TEXT, WHAT_WE_DO } from './roles'
import { useFilm } from './useFilm'
import { WorldLink } from './WorldLink'

const WorldsCanvas = lazy(() => import('../engine/WorldsCanvas'))

/** One screen longer than its scene and overlapping the next, so links and the scroll position agree on where a world is. */
const screens = (n: number) => ({ height: `calc(${n + 1} * 100svh)` }) as CSSProperties
const colours = (w: World) => ({ '--a': w.accent, '--l': w.light }) as CSSProperties
const landing = (id: SceneId) => progressOf(id) * FILM_LENGTH
/** The moment the five roles are on screen, for keyboard focus. */
const TEAM_AT = 2.3
const STOPS: SceneId[] = ['city', ...WORLDS.map((w) => w.key), 'together']

type Props = {
  /** switches to the still version */
  onStill: () => void
  /** the 3D part could not load or broke */
  onFail: () => void
  /** what follows the film, over its last scene */
  children: ReactNode
}

/**
 * The film. One canvas behind the page; the page itself is a stack of tall sections with a frame that stands still
 * while they pass. All words are ordinary HTML in reading order; the clock only sets how visible they are.
 */
export function WorldsFilm({ onStill, onFail, children }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const cues = useRef(new Map<string, HTMLElement>())
  const shown = useRef('')
  const [ready, setReady] = useState(false)
  const [dock, setDock] = useState(-1)
  const [role, setRole] = useState(-1)
  const arrived = useNavigationType()
  const [from] = useState(() => {
    const key = window.location.hash.slice(1)
    if (isWorldKey(key)) return landing(key)
    return arrived === 'POP' && !key ? placeLeft() : null
  })
  /** The way back from a page: its picture stands here until the film can take over from it. */
  const [poster, setPoster] = useState<WorldKey | null>(() => {
    const key = comingFrom()
    return key && from !== null && sceneAtUnit(from).layer.scene === key ? key : null
  })

  const cue = (id: string) => (el: HTMLElement | null) => { if (el) cues.current.set(id, el); else cues.current.delete(id) }

  const draw = useCallback((film: Film) => {
    const { state, speed, unit, turn, anchors, cut, words } = film
    const { scene } = state.layer
    const root = frame.current
    if (root) {
      // the contact part has its own controls: the dock makes room
      root.toggleAttribute('data-contact', unit > FILM_LENGTH - 0.3)
      root.toggleAttribute('data-after', unit > FILM_LENGTH + 0.3)
    }
    const arriving = (cut ? Math.max(0, cut.t * 2 - 1) : 1) * words
    for (const part of ['city', 'arrival', 'inside', 'team', 'together'] as (keyof TextState)[]) {
      const el = cues.current.get(`${scene}:${part}`)
      if (!el) continue
      show(el, state.text[part] * arriving)
      // only on the text that is in view: set on the page they would restyle all of it, every frame
      if (state.text[part] < 0.004) continue
      el.style.setProperty('--v', speed.toFixed(2))
      el.style.setProperty('--px', turn.leanX.toFixed(2))
    }
    const enter = cues.current.get(`${scene}:enter`)
    if (enter) show(enter, Math.max(state.text.arrival, state.text.inside, state.text.team) * arriving)
    // the scene that just left the stage takes its words along
    if (shown.current !== scene) {
      cues.current.forEach((el, id) => { if (!id.startsWith(`${scene}:`)) show(el, 0) })
      shown.current = scene
    }
    const team = cues.current.get(`${scene}:${scene === 'together' ? 'together' : 'team'}`)
    if (team && anchors.shown) {
      const active = scene === 'together' && film.role >= 0 ? film.role : Math.min(4, Math.floor(state.layer.object.job))
      team.querySelectorAll<HTMLElement>('[data-role]').forEach((el, i) => {
        el.style.setProperty('--x', `${anchors.xy[i * 2].toFixed(1)}px`)
        el.style.setProperty('--y', `${anchors.xy[i * 2 + 1].toFixed(1)}px`)
        if ((el.dataset.on === '1') !== (i === active)) el.dataset.on = i === active ? '1' : '0'
      })
    }
    setDock(dockIndex(unit / FILM_LENGTH))
  }, [])
  const { film, go } = useFilm(track, draw, from)

  useLayoutEffect(() => {
    if (poster) film.under(poster)
    // only for the first frame
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film])
  // in a layout effect: a moment later the next page has already scrolled the window to its own top
  useLayoutEffect(() => {
    const leave = () => leaveAt(film.unit)
    window.history.scrollRestoration = 'manual'
    window.addEventListener('pagehide', leave)
    onStage(film)
    return () => {
      window.history.scrollRestoration = 'auto'
      window.removeEventListener('pagehide', leave)
      onStage(null)
      leave()
    }
  }, [film])

  const at = dock >= 0 && dock < WORLDS.length ? WORLDS[dock].key : null
  useEffect(() => {
    if (!ready || poster) return
    const timer = window.setTimeout(() => void rehearse(at ?? WORLDS[0].key), 250)
    return () => window.clearTimeout(timer)
    // once, when the film has started
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  // whoever stays with a world for a moment may want to go in
  useEffect(() => {
    if (!ready || !at) return
    const timer = window.setTimeout(() => prepare(at), 500)
    return () => window.clearTimeout(timer)
  }, [ready, at])

  // picking a role lasts until the visitor scrolls on
  useEffect(() => { film.role = role }, [film, role])
  useEffect(() => {
    if (role < 0) return
    const y = window.scrollY
    const off = () => { if (Math.abs(window.scrollY - y) > 60) setRole(-1) }
    window.addEventListener('scroll', off, { passive: true })
    return () => window.removeEventListener('scroll', off)
  }, [role])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if ((e.target as Element).closest?.('input, textarea, select, dialog, [contenteditable]')) return
      const { previous, next } = jumpTargets(film.goal / FILM_LENGTH)
      const to = e.key === 'ArrowRight' ? next : previous
      if (to === null || film.goal > FILM_LENGTH) return
      e.preventDefault()
      go(to * FILM_LENGTH)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [film, go])

  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType === 'mouse' || film.turn.held) film.turn.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
      film.turn.move(e.clientX, e.clientY, window.innerWidth)
    }
    const onUp = (e: globalThis.PointerEvent) => {
      film.turn.release()
      if (e.pointerType !== 'mouse') film.turn.point(0, 0)
      delete document.documentElement.dataset.holding
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [film])

  function grab(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('a, button, input, dialog')) return
    if (e.pointerType === 'mouse') { e.preventDefault(); document.documentElement.dataset.holding = '' }
    film.turn.grab(e.clientX, e.clientY)
  }

  /** Someone who tabs to a link in a scene that is not on screen goes to that scene. */
  function reveal(e: FocusEvent, unit: number) {
    if (!e.target.matches(':focus-visible')) return
    if (Math.abs(film.goal - unit) > 0.5) go(unit)
  }

  const goTo = (index: number) => go(landing(STOPS[index + 1]))

  return (
    <div ref={frame} className="w-film" onPointerDown={grab}>
      <div className="w-stage" data-ready={ready || undefined} role="img" aria-label="Een film in 3D: een basis bij nacht, negen onderdelen met elk een eigen voorwerp, en de basis bij het eerste licht.">
        <Guard onError={onFail}>
          <Suspense fallback={null}><WorldsCanvas film={film} onReady={() => setReady(true)} onLost={onFail} /></Suspense>
        </Guard>
        {poster && <Poster world={poster} film={film} onGone={() => setPoster(null)} />}
      </div>

      <div className="w-shade" aria-hidden="true" />
      <div ref={track} style={{ height: `calc(${FILM_LENGTH} * 100svh)` }}>
        <section aria-labelledby="w-city" className="w-scene" style={screens(CITY_LENGTH)}>
          <div className="w-frame">
            <div ref={cue('city:city')} className="w-cue w-city" style={{ '--in': 1 } as CSSProperties}>
              <h1 id="w-city" className="w-title"><span className="w-t1">Night</span> <span className="w-t2">Operations.</span></h1>
              <p className="w-motto w-t2">Jij slaapt. Wij doen het werk.</p>
              <p className="w-lead w-t3">{WHAT_WE_DO}</p>
              <p className="w-city-more w-t3">
                <button type="button" className="w-enter" style={{ '--a': WORLDS[0].accent } as CSSProperties} onClick={() => goTo(0)}>Bekijk wat we doen</button>
                <button type="button" className="w-quiet" onClick={onStill}>Liever zonder beweging</button>
              </p>
            </div>
          </div>
        </section>

        {WORLDS.map((world) => {
          const c = CONTENT[world.key]
          const at = startOf(world.key)
          return (
            <section key={world.key} id={world.key} aria-labelledby={`w-${world.key}`} className="w-scene" style={{ ...screens(WORLD_LENGTH), ...colours(world) }}>
              <div className="w-frame">
                <div ref={cue(`${world.key}:arrival`)} className="w-cue w-arrival">
                  <p className="w-status w-t1">{c.status}</p>
                  <h2 id={`w-${world.key}`} className="w-name w-t2">{world.name}</h2>
                  <p className="w-lead w-t3">{c.line}</p>
                </div>
                <ul ref={cue(`${world.key}:inside`)} className="w-cue w-facts" aria-label="In het kort">
                  {c.facts.map((fact, i) => <li key={fact} className={`w-t${i + 1}`}>{fact}</li>)}
                </ul>
                <div ref={cue(`${world.key}:team`)} className="w-cue w-team">
                  <h3 className="sr-only">Het team</h3>
                  <ol>
                    {ROLES.map((r) => (
                      <li key={r.key} data-role={r.key}>
                        <span className="w-tag">{r.name}</span>
                        <p className="w-role">{c.team[r.key]}</p>
                      </li>
                    ))}
                  </ol>
                </div>
                <div ref={cue(`${world.key}:enter`)} className="w-cue w-go" onFocus={(e) => reveal(e, at + (film.unit > at + 1.8 && film.unit < at + WORLD_LENGTH ? TEAM_AT : 0.34))}>
                  <WorldLink world={world} />
                </div>
              </div>
            </section>
          )
        })}

        <section id="samen" aria-labelledby="w-samen" className="w-scene" style={screens(TOGETHER_LENGTH)}>
          <div className="w-frame">
            <div ref={cue('together:together')} className="w-cue w-team w-together" onFocus={(e) => reveal(e, landing('together') + 0.5)}>
              <div className="w-together-head">
                <h2 id="w-samen" className="w-name w-t1">Zo gaat een opdracht rond</h2>
                <p className="w-t2">Elk onderdeel heeft dezelfde vijf rollen. Aan het eind lees jij het resultaat en zeg je ja of nee. Alleen de chat geeft op bekende vragen zelf antwoord.</p>
              </div>
              <ol>
                {ROLES.map((r, i) => (
                  <li key={r.key} data-role={r.key}>
                    <button type="button" className="w-tag" aria-pressed={role === i} onClick={() => setRole(role === i ? -1 : i)}>{r.name}</button>
                    <p className="w-role">{ROLE_TEXT[r.key]}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      </div>

      <Dock current={dock} onGo={goTo} />
      {children}
    </div>
  )
}

/** The picture of the page over the film. It dissolves into the same shot in the film, and then the camera pulls back. */
function Poster({ world, film, onGone }: { world: WorldKey; film: Film; onGone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const gone = useRef(onGone)
  useEffect(() => { gone.current = onGone })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let here = true
    let frame = 0
    // however slow the 3D part is, or if it never comes: the picture does not stay for ever
    const late = performance.now() + 6000
    void el.querySelector('img')!.decode?.().catch(() => {}).then(() => { if (here) el.dataset.ready = '' })
    const look = () => {
      if (!film.settled && performance.now() < late) { frame = requestAnimationFrame(look); return }
      const end = () => { if (here) gone.current() }
      const out = el.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'linear', fill: 'both' })
      if (out) out.finished.then(end, end); else end()
      window.setTimeout(() => film.surface(), 90)
    }
    frame = requestAnimationFrame(look)
    return () => { here = false; cancelAnimationFrame(frame) }
  }, [film])
  return (
    <div ref={ref} className="w-poster">
      <img src={`${import.meta.env.BASE_URL}worlds/${world}/${usesPhone(window.innerWidth, window.innerHeight) ? 'cover-phone' : 'cover'}.webp`} alt="" decoding="sync" />
    </div>
  )
}

function show(el: HTMLElement, amount: number) {
  const value = amount < 0.004 ? '0' : amount > 0.996 ? '1' : amount.toFixed(3)
  if (el.style.getPropertyValue('--in') === value) return
  el.style.setProperty('--in', value)
  el.toggleAttribute('data-on', amount > 0.5)
}

class Guard extends Component<{ onError: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV) console.error(error)
    this.props.onError()
  }
  render() { return this.state.broken ? null : this.props.children }
}
