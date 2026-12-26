import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from 'react'
import { useNavigationType } from 'react-router'
import { CONTENT } from '../content'
import { BEATS, STILL_LENGTH, beatAt, beatOf, dockOf } from '../film/stills'
import { leaveAt, placeLeft } from '../film/visit'
import { ROLES, WORLDS, isWorldKey, type World } from '../worlds'
import { Dock } from './Dock'
import { prepare } from './passage'
import { ROLE_TEXT, WHAT_WE_DO } from './roles'
import { WorldLink } from './WorldLink'

/** Shots taken from the film itself, so both versions are the same place. A missing one leaves the lit room. */
const SHOTS = import.meta.glob<string>('../../site/assets/stills/*.webp', { eager: true, query: '?url', import: 'default' })
const shotOf = (id: string, shape: 'wide' | 'tall') => SHOTS[`../../site/assets/stills/${id}-${shape}.webp`]
const FADE = 650
const LEAVE = 140

const colours = (w: World) => ({ '--a': w.accent, '--l': w.light }) as CSSProperties
const accentOf = (beat: number) => WORLDS.find((w) => w.key === BEATS[beat].scene)?.accent
const screens = (n: number) => ({ height: `calc(${n + 1} * 100svh)` }) as CSSProperties

/** A soft fade is not movement. It runs from script, because the styles switch every transition off.
 *  The old text is gone before the new one comes, so two texts never share a place. */
function useFade<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null)
  const before = useRef(on)
  const running = useRef<Animation | undefined>(undefined)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // a visitor who scrolls fast leaves before the text has fully come in
    const from = Number(getComputedStyle(el).opacity) || 0
    running.current?.cancel()
    el.style.setProperty('--in', on ? '1' : '0')
    el.toggleAttribute('data-on', on)
    if (before.current !== on) running.current = el.animate?.([{ opacity: on ? 0 : from }, { opacity: on ? 1 : 0 }], { duration: on ? FADE : LEAVE, delay: on ? LEAVE : 0, fill: 'backwards', easing: on ? 'ease-out' : 'linear' })
    before.current = on
  }, [on])
  return ref
}

type Props = {
  /** null when this browser cannot play the film */
  onPlay: (() => void) | null
  /** why it stands still */
  reason: string
  children: ReactNode
}

/** The film as standing shots: one full window that fades from place to place while the page scrolls. */
export function WorldsStills({ onPlay, reason, children }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const arrived = useNavigationType()
  const [beat, setBeat] = useState(() => {
    const key = window.location.hash.slice(1)
    return isWorldKey(key) ? beatOf(key) : 0
  })

  const unit = () => Math.max(1, (track.current?.offsetHeight ?? 0) / STILL_LENGTH || window.innerHeight)
  const go = useCallback((to: number) => {
    window.scrollTo({ top: to * unit(), behavior: 'instant' })
    setBeat(to)
  }, [])

  useLayoutEffect(() => {
    const key = window.location.hash.slice(1)
    // coming back from the page of a world, or following a link to one
    const from = isWorldKey(key) ? beatOf(key) : arrived === 'POP' && !key ? placeLeft() : null
    if (from !== null) window.scrollTo({ top: from * unit(), behavior: 'instant' })
    window.history.scrollRestoration = 'manual'
    let at = 0
    const read = () => {
      at = window.scrollY / unit()
      setBeat(beatAt(at))
      root.current?.toggleAttribute('data-contact', at > STILL_LENGTH - 0.45)
      root.current?.toggleAttribute('data-after', at > STILL_LENGTH + 0.3)
    }
    read()
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    return () => {
      leaveAt(at)
      window.history.scrollRestoration = 'auto'
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
    // only the first position depends on how the visitor arrived
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if ((e.target as Element).closest?.('input, textarea, select, dialog, [contenteditable]')) return
      const to = beat + (e.key === 'ArrowRight' ? 1 : -1)
      if (to < 0 || to >= STILL_LENGTH) return
      e.preventDefault()
      go(to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [beat, go])

  const reveal = (e: FocusEvent, to: number) => {
    if (e.target.matches(':focus-visible') && BEATS[beat].scene !== BEATS[to].scene) go(to)
  }
  const here = BEATS[beat].scene
  useEffect(() => {
    if (!isWorldKey(here)) return
    const timer = window.setTimeout(() => prepare(here), 700)
    return () => window.clearTimeout(timer)
  }, [here])

  return (
    <div ref={root} className="w-film w-stills">
      <div className="w-stage" aria-hidden="true">
        {BEATS.map((b, i) => Math.abs(i - beat) < 3 && <Shot key={b.id} id={b.id} on={i === beat} first={i === 0} accent={accentOf(i)} />)}
      </div>
      <div className="w-shade" aria-hidden="true" />

      <div ref={track} style={{ height: `calc(${STILL_LENGTH} * 100svh)` }}>
        <section aria-labelledby="w-city" className="w-scene" style={screens(1)}>
          <div className="w-frame">
            <Cue on={here === 'city'} className="w-city">
              <h1 id="w-city" className="w-title"><span>Night</span> <span>Operations.</span></h1>
              <p className="w-motto">Jij slaapt. Wij doen het werk.</p>
              <p className="w-lead">{WHAT_WE_DO}</p>
              {onPlay && (
                <div className="w-play">
                  <button type="button" className="w-enter" style={colours(WORLDS[0])} onClick={onPlay}>
                    <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3" fill="currentColor"><path d="M2 1v10l9-5z" /></svg>
                    Met beweging bekijken
                  </button>
                  <p>{reason}</p>
                </div>
              )}
            </Cue>
          </div>
        </section>

        {WORLDS.map((world) => {
          const c = CONTENT[world.key]
          const at = beatOf(world.key)
          return (
            <section key={world.key} id={world.key} aria-labelledby={`w-${world.key}`} className="w-scene" style={{ ...screens(2), ...colours(world) }}>
              <div className="w-frame">
                <Cue on={beat === at} className="w-arrival">
                  <p className="w-status">{c.status}</p>
                  <h2 id={`w-${world.key}`} className="w-name">{world.name}</h2>
                  <p className="w-lead">{c.line}</p>
                </Cue>
                <Cue on={beat === at + 1} className="w-facts-box">
                  <ul className="w-facts" aria-label="In het kort">{c.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
                </Cue>
                <Cue on={here === world.key} className="w-go" onFocus={(e) => reveal(e, at)}>
                  <WorldLink world={world} />
                </Cue>
              </div>
            </section>
          )
        })}

        <section id="samen" aria-labelledby="w-samen" className="w-scene" style={screens(1)}>
          <div className="w-frame">
            <Cue on={here === 'together'} className="w-still-team">
              <h2 id="w-samen" className="w-name">Zo gaat een opdracht rond</h2>
              <p className="w-lead">Elk onderdeel heeft dezelfde vijf rollen. Aan het eind lees jij het resultaat en zeg je ja of nee. Alleen de chat geeft op bekende vragen zelf antwoord.</p>
              <ol>
                {ROLES.map((r) => <li key={r.key}><h3>{r.name}</h3><p>{ROLE_TEXT[r.key]}</p></li>)}
              </ol>
            </Cue>
          </div>
        </section>
      </div>
      <Dock current={dockOf(beat)} onGo={(i) => go(i < 0 ? 0 : i >= WORLDS.length ? beatOf('together') : beatOf(WORLDS[i].key))} />
      {children}
    </div>
  )
}

function Cue({ on, className, onFocus, children }: { on: boolean; className: string; onFocus?: (e: FocusEvent) => void; children: ReactNode }) {
  return <div ref={useFade<HTMLDivElement>(on)} className={`w-cue ${className}`} onFocus={onFocus}>{children}</div>
}

/** One full window. The new one fades in over the old one, which stays until that is done. */
function Shot({ id, on, first, accent }: { id: string; on: boolean; first: boolean; accent?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(false)
  const [missing, setMissing] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const lasting = was.current && !on
    const starting = on && !was.current
    was.current = on
    el.style.zIndex = on ? '2' : lasting ? '1' : '0'
    el.style.opacity = on ? '1' : '0'
    if (lasting) el.animate?.([{ opacity: 1 }, { opacity: 1 }], { duration: FADE })
    if (!starting) return
    const fade = () => el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease-in-out' })
    fade()
  }, [on])
  const [wide, tall] = [shotOf(id, 'wide'), shotOf(id, 'tall')]
  return (
    <div ref={ref} className="w-shot" data-shot={id} style={accent ? { '--a': accent } as CSSProperties : undefined}>
      {wide && !missing && (
        <picture>
          {tall && <source media="(max-aspect-ratio: 9/10)" srcSet={tall} />}
          <img src={wide} alt="" decoding="async" fetchPriority={first ? 'high' : 'auto'} onError={() => setMissing(true)} />
        </picture>
      )}
    </div>
  )
}
