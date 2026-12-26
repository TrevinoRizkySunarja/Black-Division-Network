import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { POSES, towerPose } from '../camera/poses'
import { defaultHQState, towerStatus, type HQState } from '../hq/state'
import { DECKS, DECK_GAP, DEPARTMENTS, TOWER_HEIGHTS, towerPosition, type DeptKey } from '../layout'
import { CameraRig, HQScene } from '../lazy'
import { Stage, prefersReducedMotion } from '../Stage'
import { DepartmentPanel, Lock, type ExplorerAgent } from './DepartmentPanel'
import { HQMap } from './HQMap'
import { IDLE, focusReducer, opened, openness, wantedKey } from './focusMachine'

type Props = {
  agents: Partial<Record<DeptKey, ExplorerAgent[]>>
  /** approvals waiting, per department */
  pending?: Partial<Record<DeptKey, number>>
  /** departments this person may not enter: no light in the picture, "op slot" in the list. They open to say why. */
  locked?: DeptKey[]
  /**
   * The department that is open at the start. A later change is followed too, so a hash or route can drive the
   * explorer (browser back). Changes that come in this way don't call onChange and don't move the focus.
   */
  initial?: DeptKey | null
  /** The visitor opened a department, or went back to the overview (null). Called at the start of the movement. */
  onChange?: (key: DeptKey | null) => void
  /** Replaces the agent list in the panel. The heading, the way back and the focus handling stay. */
  renderPanel?: (key: DeptKey) => ReactNode
  /** On the outer box. Set the height of the picture with e.g. `[--explorer-h:56vh]`. */
  className?: string
}

const ALL_ON = Object.fromEntries(DEPARTMENTS.map((d) => [d.key, 1])) as Record<DeptKey, number>
const NO_AGENTS: ExplorerAgent[] = []
const NOTHING_LOCKED: DeptKey[] = []
/** A press that travels further than this is a drag or a scroll. */
const TAP = 7.5

/** The base to look into: a picture, a button per department, and a panel for the opened one. */
export function DepartmentExplorer({ agents, pending, locked = NOTHING_LOCKED, initial = null, onChange, renderPanel, className = '' }: Props) {
  const [state, dispatch] = useReducer(focusReducer, initial, (key) => (key ? opened(key) : IDLE))
  /** the tower under the pointer, and the button under the pointer or with keyboard focus */
  const [hover, setHover] = useState<DeptKey | null>(null)
  const [peek, setPeek] = useState<DeptKey | null>(null)

  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const buttons = useRef<Partial<Record<DeptKey, HTMLButtonElement | null>>>({})
  const asked = useRef(initial)
  const takeFocus = useRef(false)
  const reveal = useRef<HTMLButtonElement | null>(null)
  /** Was the last input here a key? Browsers guess wrong when focus is moved after a click on the canvas. */
  const keyboard = useRef(false)
  const change = useRef(onChange)
  useLayoutEffect(() => { change.current = onChange }, [onChange])

  const go = useCallback((key: DeptKey | null, by: 'visitor' | 'parent' = 'visitor') => {
    const before = asked.current
    if (key === before) return
    asked.current = key
    dispatch(key ? { type: 'select', key } : { type: 'close' })
    if (prefersReducedMotion()) dispatch({ type: 'tick', dt: Infinity })
    takeFocus.current = by === 'visitor' && key !== null
    if (key === null && before && (by === 'visitor' || panel.current?.contains(document.activeElement))) {
      const button = buttons.current[before]
      moveFocus(button, keyboard.current)
      if (keyboard.current) reveal.current = button ?? null
    }
    if (by === 'visitor') change.current?.(key)
  }, [])
  const back = useCallback(() => go(null), [go])

  const followed = useRef(initial)
  useEffect(() => {
    if (followed.current === initial) return
    followed.current = initial
    go(initial, 'parent')
  }, [initial, go])

  const { phase } = state
  const moving = phase === 'opening' || phase === 'closing'
  useEffect(() => {
    if (!moving) return
    let last = performance.now()
    let raf = requestAnimationFrame(function step(now) {
      // The same cap as the camera, so floors and camera stay together on a slow machine.
      dispatch({ type: 'tick', dt: Math.min(Math.max(0, now - last), 50) })
      last = now
      raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [moving])

  const wanted = wantedKey(state)
  useEffect(() => {
    if (!wanted || !takeFocus.current) return
    takeFocus.current = false
    reveal.current = null
    panel.current?.scrollTo?.(0, 0)
    moveFocus(panel.current, keyboard.current)
    showTogether(frame.current, panel.current)
  }, [wanted])

  // Only once the panel is gone: on a phone the button moves up then.
  useEffect(() => {
    const button = reveal.current
    if (phase !== 'idle' || !button) return
    reveal.current = null
    button.scrollIntoView?.({ block: 'nearest' })
  }, [phase])

  useEffect(() => {
    if (!wanted) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const target = e.target as Node
      if (target === document.body || root.current?.contains(target)) {
        keyboard.current = true
        go(null)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [wanted, go])

  // The scene reports a tower first (native events on the canvas); a press it did not claim is a click outside.
  const claimed = useRef(false)
  const down = useRef<[number, number]>([0, 0])
  const onPress = (e: PointerEvent) => {
    keyboard.current = false
    claimed.current = false
    down.current = [e.clientX, e.clientY]
  }
  const onClick = (e: MouseEvent) => {
    const taken = claimed.current
    claimed.current = false
    if (taken || Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) >= TAP) return
    const onMap = (e.target as Element).closest('[data-tower]')?.getAttribute('data-tower')
    go((onMap as DeptKey | undefined) ?? null)
  }
  const onSelect = useCallback((key: DeptKey) => {
    claimed.current = true
    go(key)
  }, [go])

  // The model and its shaders take a moment. Until then the frame is black, and says why.
  const [arrived, setArrived] = useState(false)
  const onArrive = useCallback(() => setArrived(true), [])

  /** the department in the panel: on a switch the new one is there at once, while the old tower still closes */
  const shown = wanted ?? state.key
  const covered = useCovered(frame, panel, shown !== null)
  const open = openness(state)
  // A focused tower that is not open is only outlined and named: exactly what pointing at a button should do.
  const focus = state.key ?? peek
  const hq = useMemo<HQState>(
    () => ({ ...defaultHQState, toolsLit: 1, coreFlow: 1, activation: ALL_ON, colours: true, shut: Object.fromEntries(locked.map((key) => [key, true])), focus, openness: open, agents, pending }),
    [focus, open, agents, pending, locked],
  )
  const pose = useMemo(() => (state.key ? towerPose(state.key) : POSES.overview), [state.key])

  return (
    <div
      ref={root}
      className={`@container ${className}`}
      onPointerDownCapture={onPress}
      onKeyDownCapture={() => {
        keyboard.current = true
        root.current?.querySelectorAll('[data-quiet]').forEach((el) => el.removeAttribute('data-quiet'))
      }}
    >
      <div ref={frame} className="relative scroll-mt-[var(--explorer-top,0.5rem)]">
        <div
          className="relative h-[var(--explorer-h,clamp(20rem,50svh,27rem))] overflow-hidden rounded-panel border border-line bg-void select-none @4xl:h-[var(--explorer-h,clamp(28rem,74svh,47.5rem))]"
          onClick={onClick}
        >
          <Stage
            className="absolute inset-0"
            label="Kaart van de basis met negen afdelingen. Elke afdeling heeft hieronder een eigen knop."
            fallback={<div className="absolute inset-y-0 left-0" style={{ right: `${covered * 100}%` }}><HQMap state={hq} hover={hover ?? peek} /><Shown then={onArrive} /></div>}
          >
            <CameraRig pose={pose} offset={[-covered / 2, 0]} />
            <HQScene state={hq} onSelect={onSelect} onHover={setHover} onArrive={onArrive} />
            {state.key && open > 0 && <OpenTower dept={state.key} open={open} claim={() => { claimed.current = true }} />}
          </Stage>
          <p
            className={`pointer-events-none absolute bottom-3 left-3 rounded-control bg-panel px-2.5 py-1.5 text-[0.8125rem] text-soft transition-opacity duration-[var(--bd-dur-state)] ${shown ? 'opacity-0' : ''}`}
          >
            {arrived ? 'Kies een module, of een afdeling hieronder.' : 'De kaart wordt geladen. Kies hieronder alvast een afdeling.'}
          </p>
        </div>
        {shown && (
          <DepartmentPanel
            ref={panel}
            dept={shown}
            agents={agents[shown] ?? NO_AGENTS}
            pending={pending?.[shown]}
            onClose={back}
            leaving={!wanted}
            body={renderPanel}
            className="mt-2 @4xl:absolute @4xl:top-3 @4xl:right-3 @4xl:mt-0 @4xl:max-h-[calc(100%-1.5rem)] @4xl:w-[22rem]"
          />
        )}
      </div>
      <Rail agents={agents} pending={pending} locked={locked} current={wanted} hover={hover} buttons={buttons} go={go} onPeek={setPeek} />
    </div>
  )
}

/** Tells that the flat map is there. */
function Shown({ then }: { then: () => void }) {
  useEffect(then, [then])
  return null
}

/** The opened tower is taller than the box HQScene listens on; without this its upper floors count as "outside". */
function OpenTower({ dept, open, claim }: { dept: DeptKey; open: number; claim: () => void }) {
  const [x, y, z] = towerPosition(dept)
  const height = TOWER_HEIGHTS[dept] + (DECKS - 1) * DECK_GAP * open + 0.2
  return (
    <mesh visible={false} position={[x, y + height / 2, z]} scale-y={height} onClick={(e) => { e.stopPropagation(); claim() }} onPointerOver={(e) => e.stopPropagation()}>
      <boxGeometry args={[2.1, 1, 2.1]} />
    </mesh>
  )
}

/** Focus without a scroll, and without the focus ring when a pointer caused it. */
function moveFocus(el: HTMLElement | null | undefined, ring: boolean) {
  el?.toggleAttribute('data-quiet', !ring)
  el?.focus({ preventScroll: true })
}

/** Part of the picture's width that lies under the panel: 0 when the panel stands below it (narrow). */
function useCovered(frame: React.RefObject<HTMLElement | null>, panel: React.RefObject<HTMLElement | null>, open: boolean): number {
  const [covered, setCovered] = useState(0)
  useLayoutEffect(() => {
    const box = frame.current
    const side = panel.current
    if (!open || !box || !side) return
    const measure = () => setCovered(
      getComputedStyle(side).position === 'absolute' && box.offsetWidth ? (side.offsetWidth + 12) / box.offsetWidth : 0,
    )
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [frame, panel, open])
  return open ? covered : 0
}

/** Scroll as little as possible, so that the picture and the first agents are on screen together. */
function showTogether(frame: HTMLElement | null, panel: HTMLElement | null) {
  if (!frame?.scrollIntoView || !panel) return
  const behavior = prefersReducedMotion() ? 'instant' : 'smooth'
  const below = getComputedStyle(panel).position !== 'absolute'
  const { top } = frame.getBoundingClientRect()
  if (!below) frame.scrollIntoView({ block: 'nearest', behavior })
  else if (top < 0 || panel.getBoundingClientRect().top + 240 > window.innerHeight) frame.scrollIntoView({ block: 'start', behavior })
}

const DOT = { running: 'bg-status-running', ready: 'bg-status-ready', needs_tool: 'bg-status-needs-tool', off: 'border border-muted' }

/** One line per department; what needs attention comes first. */
function summary(agents: ExplorerAgent[]): string {
  const status = towerStatus(agents)
  if (!agents.length) return 'geen agents'
  if (status === 'off') return 'uitgeschakeld'
  const n = agents.filter((a) => a.enabled && a.status === status).length
  if (status === 'needs_tool') return n === 1 ? '1 wacht op tool' : `${n} wachten op tool`
  if (status === 'running') return n === 1 ? '1 draait' : `${n} draaien`
  return n === 1 ? '1 workflow klaar' : `${n} workflows klaar`
}

type RailProps = {
  agents: Props['agents']
  pending: Props['pending']
  locked: DeptKey[]
  current: DeptKey | null
  hover: DeptKey | null
  buttons: React.RefObject<Partial<Record<DeptKey, HTMLButtonElement | null>>>
  go: (key: DeptKey | null) => void
  onPeek: (key: DeptKey | null) => void
}

/** The departments as buttons: the way in for keyboard and screen reader, and the legend of the picture. */
const Rail = memo(function Rail({ agents, pending, locked, current, hover, buttons, go, onPeek }: RailProps) {
  return (
    <ul
      role="list"
      aria-label="Afdelingen"
      className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line @xs:grid-cols-3 @min-[72rem]:grid-cols-9"
    >
      {DEPARTMENTS.map(({ key, short }) => {
        const list = agents[key] ?? NO_AGENTS
        const waiting = pending?.[key] ?? 0
        const active = current === key
        const shut = locked.includes(key)
        return (
          <li key={key} className={shut ? 'bg-ink' : 'bg-panel'}>
            <button
              ref={(el) => { buttons.current[key] = el }}
              type="button"
              aria-expanded={active}
              onClick={() => go(active ? null : key)}
              onPointerEnter={() => onPeek(key)}
              onPointerLeave={() => onPeek(null)}
              onFocus={(e) => { if (!e.currentTarget.hasAttribute('data-quiet') && e.currentTarget.matches(':focus-visible')) onPeek(key) }}
              onBlur={(e) => { e.currentTarget.removeAttribute('data-quiet'); onPeek(null) }}
              className={`relative flex min-h-14 w-full flex-col justify-center gap-0.5 px-3 py-2 text-left outline-offset-[-3px]! data-quiet:outline-none! transition-colors duration-[var(--bd-dur-hover)] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:origin-left before:bg-signal before:transition-transform before:duration-[var(--bd-dur-state)] before:ease-bd-out ${active ? 'before:scale-x-100' : 'before:scale-x-0'} ${shut ? 'text-muted hover:text-soft' : `hover:bg-raised ${active || hover === key ? 'bg-raised' : ''}`}`}
            >
              <span className={`text-sm ${shut ? '' : 'font-medium'}`}>{short}</span>{' '}
              {shut ? (
                <span className="flex items-center gap-1.5 text-xs"><Lock />op slot</span>
              ) : (
                <span className={`flex items-center gap-1.5 text-xs ${waiting ? 'text-warn' : 'text-muted'}`}>
                  <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${waiting ? 'bg-warn' : DOT[towerStatus(list)]}`} />
                  {waiting ? `${waiting} te keuren` : summary(list)}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
})
