import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ACTION_AT, CUES, cueOpacity, type Beat, type Cue, type FilmFeed } from '../../../three/film/timeline'
import { DEPARTMENTS, TOOLS, clamp01, ramp } from '../../../three/layout'
import { PhoneBeat } from './PhoneBeat'
import { ReportBeat } from './ReportBeat'

export type TitleTag = 'h1' | 'h2'
type Action = { href: string; text: string }

const inBeat = (beat: Beat) => CUES.filter((cue) => cue.beat === beat)
const BEAT_ORDER: Beat[] = ['establishing', 'tools', 'core', 'departments', 'approval', 'dawn']

/**
 * The captions over the film. Every cue is in the DOM from the start and only its opacity and transform follow the
 * film, so nothing reflows while scrolling. They are hidden from screen readers, which get <Story> instead; the
 * title and the two links are the exceptions.
 */
export function Captions({ feed, wide, titleAs: Title, action }: { feed: FilmFeed; wide: boolean; titleAs: TitleTag; action: Action }) {
  const cues = useRef<(HTMLDivElement | null)[]>([])
  const tools = useRef<(HTMLLIElement | null)[]>([])
  const ticks = useRef<(HTMLSpanElement | null)[]>([])
  const tour = useRef<HTMLDivElement>(null)
  const closing = useRef<HTMLAnchorElement>(null)

  useLayoutEffect(() => feed(({ state }, progress) => {
    CUES.forEach((cue, i) => {
      const el = cues.current[i]
      if (!el) return
      const opacity = cueOpacity(cue, progress)
      // up and in, then on and out, 10 px each way
      const y = (1 - opacity) * (progress < (cue.from + cue.to) / 2 ? 10 : -10)
      show(el, opacity)
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
    })
    TOOLS.forEach((_, i) => {
      const el = tools.current[i]
      if (el) el.style.opacity = String(0.38 + 0.62 * clamp01(state.toolsLit * TOOLS.length - i))
    })
    if (tour.current) {
      const first = CUES.find((c) => c.beat === 'departments')!.from
      const last = CUES.findLast((c) => c.beat === 'departments')!.to
      show(tour.current, ramp(first, first + 0.006, progress) * (1 - ramp(last - 0.006, last, progress)))
    }
    DEPARTMENTS.forEach(({ key }, i) => {
      const el = ticks.current[i]
      if (el) el.style.transform = `scaleX(${(state.activation[key] ?? 0).toFixed(3)})`
    })
    if (closing.current) {
      const shown = ramp(ACTION_AT, ACTION_AT + 0.02, progress)
      show(closing.current, shown)
      closing.current.style.transform = `translate3d(0, ${((1 - shown) * 10).toFixed(1)}px, 0)`
    }
  }), [feed])

  return (
    <div
      className={wide
        ? 'pointer-events-none absolute inset-y-0 left-0 grid w-[min(36rem,42vw)] items-center pl-[max(var(--bd-gutter),calc((100vw-90rem)/2))]'
        : 'pointer-events-none absolute inset-x-0 bottom-0 grid items-end px-[var(--bd-gutter)] pb-14'}
    >
      {CUES.map((cue, i) => {
        const opening = cue.beat === 'establishing'
        return (
          <div
            key={cue.id}
            ref={(el) => { cues.current[i] = el }}
            className={`[grid-area:1/1] will-change-[opacity,transform] ${boxOf(cue, wide)}`}
            style={{ opacity: opening ? 1 : 0 }}
          >
            <p aria-hidden="true" className="p-label !text-soft">{cue.label}</p>
            {opening
              ? <Title className={`bd-display mt-4 ${wide ? 'w-[44rem] max-w-[56vw] text-[clamp(2.75rem,min(1.2rem+4.4vw,11svh),6rem)]' : 'text-[clamp(2.25rem,11.4vw,4rem)]'}`}>{cue.title}</Title>
              : <p aria-hidden="true" className="bd-display mt-3 max-w-[27rem] text-display">{cue.title}</p>}
            <p aria-hidden="true" className={`mt-4 max-w-[27rem] text-pretty text-soft ${wide ? 'text-lead leading-normal' : 'pr-12 text-body leading-normal'}`}>{cue.line}</p>
            {cue.beat === 'tools' && (
              <ul aria-hidden="true" className={`mt-6 grid max-w-[27rem] gap-x-4 gap-y-1.5 font-mono ${wide ? 'grid-cols-2 text-[13px]' : 'grid-cols-3 text-[11px]'}`}>
                {TOOLS.map(({ key, name }, k) => (
                  <li key={key} ref={(el) => { tools.current[k] = el }} className="text-text">{name}</li>
                ))}
              </ul>
            )}
            {opening && <ActionLink {...action} className="mt-7" />}
            {cue.beat === 'dawn' && <ActionLink {...action} ref={closing} className="mt-6" />}
          </div>
        )
      })}
      <div
        ref={tour}
        aria-hidden="true"
        className={`[grid-area:1/1] flex items-end gap-1.5 [@media(max-height:480px)]:hidden ${wide ? 'h-[18rem]' : 'h-0'}`}
        style={{ opacity: 0 }}
      >
        {DEPARTMENTS.map(({ key }, i) => (
          <span key={key} className="h-0.5 w-7 overflow-hidden rounded-xs bg-line-strong">
            <span ref={(el) => { ticks.current[i] = el }} className="block h-full origin-left bg-text" style={{ transform: 'scaleX(0)' }} />
          </span>
        ))}
      </div>
    </div>
  )
}

/** The label keeps its height from cue to cue, whatever the length of the text under it. */
function boxOf(cue: Cue, wide: boolean) {
  if (cue.beat === 'establishing') return ''
  if (wide) return cue.beat === 'departments' ? 'min-h-[15rem]' : 'min-h-[19rem]'
  return cue.beat === 'departments' ? 'min-h-[10.75rem]' : ''
}

/** Invisible also means out of the tab order. */
function show(el: HTMLElement, opacity: number) {
  el.style.opacity = opacity.toFixed(3)
  el.style.visibility = opacity > 0.01 ? 'visible' : 'hidden'
}

function ActionLink({ href, text, className, ref }: Action & { className: string; ref?: React.Ref<HTMLAnchorElement> }) {
  return <a ref={ref} href={href} className={`p-button pointer-events-auto h-11 px-5 ${className}`}>{text}</a>
}

/**
 * The same story as plain reading text, one item per beat. Visually hidden next to the film; the visible version
 * under reduced motion and without WebGL, where it carries the title and the links as well;
 * `children` go with the opening.
 */
export function Story({ visible, titleAs, action, onItem, children }: {
  visible: boolean
  titleAs: TitleTag
  action: Action
  onItem?: (el: HTMLLIElement | null, index: number) => void
  children?: ReactNode
}) {
  return (
    <ol className={visible ? 'list-none' : 'sr-only'}>
      {BEAT_ORDER.map((beat, i) => (
        <li
          key={beat}
          ref={(el) => { onItem?.(el, i) }}
          className={visible ? 'flex flex-col justify-center border-t border-line py-12 first:border-t-0 md:min-h-[64svh] md:py-16' : undefined}
        >
          {beat === 'departments' ? <DepartmentsText visible={visible} /> : <BeatText cue={inBeat(beat)[0]} visible={visible} titleAs={titleAs} />}
          {beat === 'establishing' && visible && <ActionLink {...action} className="mt-8 self-start" />}
          {beat === 'establishing' && children}
          {beat === 'tools' && (
            <ul className={visible ? 'mt-6 grid max-w-[27rem] grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[13px]' : undefined}>
              {TOOLS.map(({ key, name }) => <li key={key}>{name}</li>)}
            </ul>
          )}
          {beat === 'approval' && <Example visible={visible}><PhoneBeat approved={false} /></Example>}
          {beat === 'dawn' && <Example visible={visible}><ReportBeat /></Example>}
          {beat === 'dawn' && visible && <ActionLink {...action} className="mt-10 self-start" />}
        </li>
      ))}
    </ol>
  )
}

function BeatText({ cue, visible, titleAs: Title }: { cue: Cue; visible: boolean; titleAs: TitleTag }) {
  const opening = cue.beat === 'establishing'
  // next to the film the title is already a real heading
  if (!visible) return <>{!opening && <p>{cue.title}</p>}<p>{cue.line}</p></>
  return (
    <>
      <p className="p-label !text-soft">{cue.label}</p>
      {opening
        ? <Title className="bd-display mt-4 text-[clamp(2.25rem,1.4rem+3.6vw,4.75rem)]">{cue.title}</Title>
        : <p className="bd-display mt-3 text-display">{cue.title}</p>}
      <p className="mt-4 max-w-[30rem] text-lead leading-normal text-soft">{cue.line}</p>
    </>
  )
}

function DepartmentsText({ visible }: { visible: boolean }) {
  return (
    <>
      {visible && <p className="p-label !text-soft">De afdelingen</p>}
      <p className={visible ? 'bd-display mt-3 text-display' : undefined}>Acht afdelingen.</p>
      <dl className={visible ? 'mt-6 max-w-[32rem]' : undefined}>
        {DEPARTMENTS.map(({ key, name, line }) => (
          <div key={key} className={visible ? 'border-t border-line py-3' : undefined}>
            <dt className="bd-heading text-[1.0625rem]">{name}</dt>
            <dd className="mt-0.5 text-soft">{line}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Example({ visible, children }: { visible: boolean; children: ReactNode }) {
  return <div className={visible ? 'mt-10 text-[0.9375rem]' : undefined}>{children}</div>
}
