import { memo } from 'react'
import { WORLDS } from '../../worlds/worlds'
import { towerStatus, type AgentDot, type HQState, type StripStatus } from '../hq/state'
import {
  CORE, CORE_HEIGHT, DECKS, DEPARTMENTS, TOWER_HEIGHTS, deckLift, towerAngle, towerPosition, type DeptKey,
} from '../layout'

/** The base as a flat drawing, for browsers without WebGL. Same state as the 3D scene, no animation. */

type Point = [number, number]
const TURN = 0.2
const PITCH = 0.5
/** A parallel view from the same side as the 3D overview. x right, y down. */
function project(x: number, y: number, z: number): Point {
  const right = x * Math.cos(TURN) - z * Math.sin(TURN)
  return [right, near(x, z) * Math.sin(PITCH) - y * Math.cos(PITCH)]
}
const near = (x: number, z: number) => x * Math.sin(TURN) + z * Math.cos(TURN)
const points = (list: Point[]) => list.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')

/** The top and the sides that face the viewer. */
function box(cx: number, cz: number, angle: number, half: number, y0: number, y1: number) {
  const corner = (i: number): Point => {
    const a = angle + Math.PI / 4 + (i * Math.PI) / 2
    return [cx + Math.sin(a) * half * Math.SQRT2, cz + Math.cos(a) * half * Math.SQRT2]
  }
  const corners = [0, 1, 2, 3].map(corner)
  const sides = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % 4]
    const mx = (a[0] + b[0]) / 2 - cx
    const mz = (a[1] + b[1]) / 2 - cz
    if (near(mx, mz) <= 0.01) return []
    const right = mx * Math.cos(TURN) - mz * Math.sin(TURN)
    return [{
      lit: right < 0,
      shape: points([project(a[0], y0, a[1]), project(b[0], y0, b[1]), project(b[0], y1, b[1]), project(a[0], y1, a[1])]),
    }]
  })
  return { top: points(corners.map(([x, z]) => project(x, y1, z))), sides }
}

const FILL: Record<StripStatus, string> = {
  running: 'var(--bd-status-running)',
  ready: 'var(--bd-status-ready)',
  needs_tool: 'var(--bd-status-needs-tool)',
  off: 'var(--bd-status-locked)',
}
const ACCENT = Object.fromEntries(WORLDS.map((w) => [w.key, w.accent])) as Record<DeptKey, string>
const TOP = 'color-mix(in srgb, var(--bd-line-strong), var(--bd-raised) 30%)'
const LIT = 'var(--bd-line)'
const SHADE = 'var(--bd-raised)'

const RING = DEPARTMENTS.map((d) => ({ ...d, at: towerPosition(d.key) })).sort((a, b) => near(a.at[0], a.at[2]) - near(b.at[0], b.at[2]))
/** The command post stands behind every module. */
const POST = { x: CORE[0], z: CORE[2] - 1.5, ground: 1.1 }
const DECK: Point[] = [[-9, -5], [10, -5], [10.2, 5], [9, 8.4], [4, 8.6], [3, 7.2], [-0.4, 7.2], [-0.4, 9.6], [-2.6, 9.6], [-2.6, 7], [-8.4, 5.4]]

export const HQMap = memo(function HQMap({ state, hover }: { state: HQState; hover: DeptKey | null }) {
  const tower = (d: (typeof RING)[number]) => <Tower key={d.key} dept={d.key} name={d.short} at={d.at} state={state} lit={hover === d.key} />
  const slab = DECK.map(([x, z]) => project(x, 0, z))
  const [gateX, gateY] = project(CORE[0], POST.ground, CORE[2])
  return (
    <svg aria-hidden="true" viewBox="-10.8 -7.6 21.6 13.4" className="size-full" strokeLinejoin="round">
      <polygon points={points(slab.map(([x, y]) => [x, y + 0.35]))} fill="var(--bd-line)" />
      <polygon points={points(slab)} fill="var(--bd-panel)" stroke="var(--bd-line-strong)" strokeWidth=".03" />
      {RING.map(({ key, at }) => {
        const [x, y] = project(...at)
        return <line key={key} x1={gateX} y1={gateY} x2={x} y2={y} stroke="var(--bd-signal)" strokeWidth=".04" opacity=".5" />
      })}
      <Solid {...box(POST.x, POST.z, 0, 1.5, POST.ground, CORE_HEIGHT)} />
      <line x1={gateX} y1={gateY - 0.1} x2={gateX} y2={project(CORE[0], POST.ground + 1.7, CORE[2])[1]} stroke="var(--bd-text)" strokeWidth=".3" />
      {RING.map(tower)}
    </svg>
  )
})

function Tower({ dept, name, at, state, lit }: { dept: DeptKey; name: string; at: [number, number, number]; state: HQState; lit: boolean }) {
  const [x, ground, z] = at
  const angle = towerAngle(dept)
  const height = TOWER_HEIGHTS[dept]
  const focused = state.focus === dept
  const open = focused ? state.openness : 0
  const marked = focused || lit
  const agents = state.agents?.[dept]
  const status = towerStatus(agents)
  const roof = ground + height + deckLift(open, DECKS - 1)
  const [lx, ly] = project(x, roof, z)
  return (
    <g data-tower={dept} className="cursor-pointer" opacity={state.openness > 0 && !focused ? 0.35 : 1}>
      {Array.from({ length: DECKS }, (_, deck) => {
        const y = ground + (height * deck) / DECKS + deckLift(open, deck)
        return (
          <g key={deck}>
            <Solid {...box(x, z, angle, 0.8 - deck * 0.07, y, y + height / DECKS - 0.05)} marked={marked} />
            {open > 0 && agents && <Agents agents={agents} deck={deck} x={x} z={z} y={y + height / DECKS} />}
          </g>
        )
      })}
      <circle cx={lx} cy={ly - 0.05} r=".13" fill={state.shut?.[dept] ? FILL.off : state.colours ? ACCENT[dept] : FILL[status]} />
      {(state.pending?.[dept] ?? 0) > 0 && <circle cx={lx} cy={ly - 0.05} r=".26" fill="none" stroke="var(--bd-warn)" strokeWidth=".06" />}
      <text x={lx} y={ly - 0.5} textAnchor="middle" fontSize=".34" fontWeight="600" fill="var(--bd-text)" className="hidden font-display @3xl:block">
        {name}
      </text>
    </g>
  )
}

function Solid({ top, sides, marked = false }: ReturnType<typeof box> & { marked?: boolean }) {
  const edge = { stroke: marked ? 'var(--bd-signal)' : 'var(--bd-line-strong)', strokeWidth: marked ? 0.05 : 0.02 }
  return (
    <>
      {sides.map((side) => <polygon key={side.shape} points={side.shape} fill={side.lit ? LIT : SHADE} {...edge} />)}
      <polygon points={top} fill={TOP} {...edge} />
    </>
  )
}

/** Two per deck from the top deck down, like the lamps in the 3D scene, near the front edge so the next deck clears them. */
function Agents({ agents, deck, x, y, z }: { agents: AgentDot[]; deck: number; x: number; y: number; z: number }) {
  const perDeck = Math.max(2, Math.ceil(agents.length / (DECKS - 1)))
  const from = (DECKS - 2 - deck) * perDeck
  if (from < 0) return null
  const row = agents.slice(from, from + perDeck)
  const [cx, cy] = project(x, y, z)
  return row.map((agent, i) => (
    <circle
      key={agent.key}
      cx={cx + (i - (row.length - 1) / 2) * Math.min(0.7, 1.3 / row.length)}
      cy={cy + 0.2}
      r=".11"
      fill={FILL[agent.enabled ? agent.status : 'off']}
    />
  ))
}
