import { flushSync } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { STILLS, filmAt, frameAt, type Film, type FilmFeed } from '../../three/film/timeline'
import { chooseMotion, deviceReducesMotion, useReducedMotion } from '../../three/motion'
import { DEPARTMENTS, HALO_RADIUS, TOOLS, toolPosition, towerPosition } from '../../three/layout'
import { CameraRig, HQScene } from '../../three/lazy'
import { Stage, supportsWebGL } from '../../three/Stage'
import { Captions, Story, type TitleTag } from './film/Captions'
import { PhoneBeat } from './film/PhoneBeat'
import { ReportBeat } from './film/ReportBeat'

type Props = {
  /** h1 when the film opens the page */
  titleAs?: TitleTag
  /** the call to action at the start and at the end */
  action?: { href: string; text: string }
}
/** `play` is null when there is no film to play. */
type VersionProps = Required<Props> & { play: ((on: boolean) => void) | null }
const ACTION = { href: '#contact', text: 'Plan een kennismaking' }
const LABEL = 'Het hoofdkantoor in 3D: acht torens rond een kern, met een ring van acht tools erboven.'
/** The film plays at night in both themes, so it brings its own copy of the night palette (styles/tokens.css). */
const NIGHT = {
  colorScheme: 'dark',
  '--bd-ink': '#0b0b0a', '--bd-panel': '#131311', '--bd-raised': '#1b1a18', '--bd-void': '#060605',
  '--bd-line': '#2a2925', '--bd-line-strong': '#3a3833', '--bd-line-control': '#6b665d',
  '--bd-text': '#ece9e1', '--bd-soft': '#beb9ae', '--bd-muted': '#979186',
  '--bd-signal': '#a6cf6a', '--bd-on-signal': '#0b0b0a',
  '--bd-signal-dim': 'rgb(166 207 106 / 0.12)', '--bd-signal-line': 'rgb(166 207 106 / 0.4)',
} as CSSProperties

/**
 * The scroll film. A tall section with a sticky stage: native scroll is the only input, so keys, touch and the
 * scrollbar work as always and scrolling back rewinds. Under reduced motion, or without WebGL, the same story is a
 * list to read, with one still picture per beat. The visitor can switch between the two (three/motion.ts).
 */
export function ScrollFilm({ titleAs = 'h2', action = ACTION }: Props) {
  const reducedMotion = useReducedMotion()
  const [webgl] = useState(supportsWebGL)
  const section = useRef<HTMLElement>(null)

  /** The other version has another length, so it starts at its beginning. */
  function play(on: boolean) {
    flushSync(() => chooseMotion(on))
    section.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
    section.current?.focus({ preventScroll: true })
  }
  const Version = webgl && !reducedMotion ? FilmVersion : StillVersion
  return (
    <section ref={section} tabIndex={-1} aria-label="Zo werkt Black Division" className="relative bg-void text-text outline-none!" style={NIGHT}>
      <Version titleAs={titleAs} action={action} play={webgl ? play : null} />
      <div id="na-de-film" className="absolute bottom-0" />
    </section>
  )
}

// ------------------------------------------------------------------ the film

function FilmVersion({ titleAs, action, play }: VersionProps) {
  const wide = useMedia('(min-width: 640px) and (min-aspect-ratio: 5/4)')
  // On a phone on its side, and a little on a small tablet, the caption takes more of the width. The building then
  // moves further over; on the phone it also stays there at dawn.
  const low = useMedia('(max-height: 480px)')
  const small = useMedia('(max-width: 1100px)')
  const [reel] = useState(createReel)
  const track = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  useScrollProgress(track, reel.set)
  useEffect(() => reel.feed((_, progress) => {
    if (line.current) line.current.style.transform = `scaleX(${progress.toFixed(4)})`
  }), [reel])
  const frame = useCallback((progress: number): [number, number] => {
    const [x, y] = frameAt(progress, wide)
    if (!wide) return [x, y]
    return [low ? 0.27 : small ? x + 0.035 : x, y]
  }, [wide, low, small])

  return (
    // 560svh of film. The stage is as tall as the largest viewport, so a phone's address bar never uncovers a gap.
    <div ref={track} className="h-[calc(560svh+100lvh)]">
      <div className="sticky top-0 h-lvh overflow-hidden">
        <Stage className="absolute inset-0" label={LABEL} fallback={<Plan />}>
          <Scene reel={reel} frame={frame} smoothing={2.5} />
        </Stage>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-svh">
          <div
            className="absolute inset-0"
            style={{
              background: wide
                ? 'linear-gradient(90deg, rgb(6 6 5 / 0.82), rgb(6 6 5 / 0.6) 26%, rgb(6 6 5 / 0) 52%)'
                : 'linear-gradient(0deg, rgb(6 6 5 / 0.94), rgb(6 6 5 / 0.8) 30%, rgb(6 6 5 / 0) 52%)',
            }}
          />
          <Captions feed={reel.feed} wide={wide} titleAs={titleAs} action={action} />
          <div aria-hidden="true">
            <Prop wide={wide} em="min(1rem, 100cqh / 36, 100cqw / 19)"><PhoneBeat feed={reel.feed} /></Prop>
            <Prop wide={wide} em="min(1rem, 100cqh / 29, 100cqw / 25.5)"><ReportBeat feed={reel.feed} /></Prop>
          </div>
          <div className={`absolute flex items-center gap-4 ${wide ? 'bottom-8 left-[max(var(--bd-gutter),calc((100vw-90rem)/2))]' : 'bottom-3 left-[var(--bd-gutter)]'}`}>
            <span aria-hidden="true" className={`h-px bg-line-control ${wide ? 'w-24' : 'w-10'}`}>
              <span ref={line} className="block h-full origin-left bg-text" style={{ transform: 'scaleX(0)' }} />
            </span>
            <a href="#na-de-film" className="pointer-events-auto inline-flex min-h-11 items-center text-sm text-soft underline-offset-4 hover:text-text hover:underline">Film overslaan</a>
            <button type="button" onClick={() => play?.(false)} className="pointer-events-auto cursor-pointer inline-flex min-h-11 items-center text-sm text-soft underline-offset-4 hover:text-text hover:underline">Stilzetten</button>
          </div>
        </div>
      </div>
      <Story visible={false} titleAs={titleAs} action={action} />
    </div>
  )
}

/** Room for the phone and the report: right of the building on wide screens, above the caption on narrow ones. */
function Prop({ wide, em, children }: { wide: boolean; em: string; children: React.ReactNode }) {
  return (
    <div
      className={`absolute grid items-center [container-type:size] ${wide
        ? 'inset-y-[4.5rem] right-[max(var(--bd-gutter),calc((100vw-84rem)/2))] w-[min(26rem,40vw)] justify-items-end'
        : 'inset-x-[var(--bd-gutter)] top-[4.5rem] bottom-[19.5rem] justify-items-center'}`}
    >
      <div style={{ fontSize: em }}>{children}</div>
    </div>
  )
}

/** Keeps the current frame of the film and tells the overlay and the scene about it, outside React's render. */
function createReel() {
  let film = filmAt(0)
  let progress = 0
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  const feed: FilmFeed = (draw) => {
    const update = () => draw(film, progress)
    update()
    return subscribe(update)
  }
  return {
    subscribe, feed,
    film: () => film,
    progress: () => progress,
    set(next: number) {
      if (next === progress) return
      progress = next
      film = filmAt(next)
      listeners.forEach((listener) => listener())
    },
  }
}
type Reel = ReturnType<typeof createReel>

/** The only thing that renders while scrolling: two elements inside the canvas, whose parts redraw without React. */
function Scene({ reel, frame, smoothing }: { reel: Reel; frame: (progress: number) => [number, number]; smoothing: number }) {
  const film: Film = useSyncExternalStore(reel.subscribe, reel.film)
  return (
    <>
      <CameraRig pose={film.pose} offset={frame(reel.progress())} smoothing={smoothing} />
      <HQScene state={film.state} />
    </>
  )
}

/** GSAP and Lenis are loaded after the first paint: the opening shot needs neither. */
function useScrollProgress(track: React.RefObject<HTMLElement | null>, onProgress: (progress: number) => void) {
  useEffect(() => {
    let stop = () => {}
    let cancelled = false
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('lenis')]).then(([{ gsap }, { ScrollTrigger }, { default: Lenis }]) => {
      const el = track.current
      if (cancelled || !el) return
      gsap.registerPlugin(ScrollTrigger)

      // Smooths the wheel only. Touch, keys and the scrollbar stay native; panels such as the chat scroll by themselves.
      const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, allowNestedScroll: true })
      const tick = (time: number) => lenis.raf(time * 1000)
      lenis.on('scroll', ScrollTrigger.update)
      gsap.ticker.add(tick)

      const playhead = { progress: 0 }
      const tween = gsap.to(playhead, {
        progress: 1,
        ease: 'none',
        onUpdate: () => onProgress(playhead.progress),
        scrollTrigger: {
          trigger: el,
          start: 'top top',
          end: () => `+=${el.offsetHeight - (el.firstElementChild as HTMLElement).offsetHeight}`,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      })
      stop = () => {
        tween.scrollTrigger?.kill()
        tween.kill()
        gsap.ticker.remove(tick)
        lenis.destroy()
      }
    }, () => {
      // Without the library the opening shot stays, and the story is still there to read.
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [track, onProgress])
}

// ------------------------------------------------------------------ the stills

const CENTRED = (): [number, number] => [0, 0]

function StillVersion({ titleAs, action, play }: VersionProps) {
  const [reel] = useState(createReel)
  const items = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    reel.set(STILLS[0])
    if (typeof IntersectionObserver === 'undefined') return
    // the beat that crosses the lower middle of the screen decides the picture, as a cut
    const observer = new IntersectionObserver((entries) => {
      const seen = entries.find((entry) => entry.isIntersecting)
      if (seen) reel.set(STILLS[items.current.indexOf(seen.target as HTMLLIElement)])
    }, { rootMargin: '-60% 0px -40% 0px' })
    items.current.forEach((item) => { if (item) observer.observe(item) })
    return () => observer.disconnect()
  }, [reel])

  return (
    <div className="mx-auto max-w-[90rem] md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-10 md:pl-[var(--bd-gutter)]">
      <div className="sticky top-0 z-10 h-[42svh] border-b border-line md:order-2 md:h-svh md:border-b-0">
        <Stage className="h-full" label={LABEL} fallback={<Plan />}>
          <Scene reel={reel} frame={CENTRED} smoothing={0} />
        </Stage>
      </div>
      <div className="px-[var(--bd-gutter)] md:px-0">
        <Story visible titleAs={titleAs} action={action} onItem={(el, i) => { items.current[i] = el }}>
          {play && (
            <div className="mt-10 max-w-[30rem] border-t border-line pt-6">
              <p className="text-soft">
                {deviceReducesMotion() ? 'Je apparaat vraagt om minder beweging, dus deze pagina staat stil.' : 'Je hebt de beweging uitgezet, dus deze pagina staat stil.'}
              </p>
              <button type="button" onClick={() => play(true)} className="p-button-ghost mt-4 h-11 cursor-pointer gap-2.5 border-line-control">
                <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3" fill="currentColor"><path d="M2 1v10l9-5z" /></svg>
                Film afspelen
              </button>
            </div>
          )}
        </Story>
      </div>
    </div>
  )
}

/** The headquarters as a floor plan, drawn from the same positions as the 3D scene. */
function Plan() {
  const edge = Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 4
    return `${(Math.sin(a) * 9.4).toFixed(2)},${(Math.cos(a) * 9.4).toFixed(2)}`
  }).join(' ')
  return (
    <svg viewBox="-12 -11 24 22" className="h-full w-full bg-void" aria-hidden="true">
      <polygon points={edge} fill="var(--bd-ink)" stroke="var(--bd-line-strong)" strokeWidth="0.05" />
      <circle r={HALO_RADIUS} fill="none" stroke="var(--bd-line-control)" strokeWidth="0.05" />
      {TOOLS.map(({ key }) => {
        const [x, , z] = toolPosition(key)
        return <circle key={key} cx={x} cy={z} r="0.16" fill="var(--bd-soft)" />
      })}
      {DEPARTMENTS.map(({ key, name }) => {
        const [x, , z] = towerPosition(key)
        return (
          <g key={key}>
            <line x1={x * 0.2} y1={z * 0.2} x2={x * 0.84} y2={z * 0.84} stroke="var(--bd-signal)" strokeOpacity="0.5" strokeWidth="0.05" />
            <rect x={x - 0.85} y={z - 0.85} width="1.7" height="1.7" rx="0.1" fill="var(--bd-raised)" stroke="var(--bd-line-control)" strokeWidth="0.05" />
            <text x={x} y={z + 1.6} textAnchor="middle" fontSize="0.56" fill="var(--bd-text)" fontFamily="var(--font-sans)">{name}</text>
          </g>
        )
      })}
      <rect x="-0.8" y="-0.8" width="1.6" height="1.6" rx="0.1" fill="var(--bd-raised)" stroke="var(--bd-soft)" strokeWidth="0.06" />
    </svg>
  )
}

function useMedia(query: string): boolean {
  const list = useMemo(() => (typeof window.matchMedia === 'function' ? window.matchMedia(query) : null), [query])
  return useSyncExternalStore(
    useCallback((change) => {
      list?.addEventListener('change', change)
      return () => list?.removeEventListener('change', change)
    }, [list]),
    () => list?.matches ?? false,
  )
}
