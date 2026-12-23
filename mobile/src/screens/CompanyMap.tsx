import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg'
import { radius, space, useTheme } from '../lib/theme'
import { AGENT_STATUS, AGENT_STATUSES, statusColor } from './companyMeta'
import type { AgentStatus, Company, DepartmentSummary } from './types'
import { Status, Tap, Txt } from './ui'

/*
 * The company as a 2.5D drawing: a 3x3 isometric plate (the knowledge base) with Claude in the middle and a
 * tower per department around it. One floor is one agent; its strip shows the agent's status.
 * The department list below the map has the same information and the same links.
 */

/** Place on the plate: [row, column]. Same keys as the web scene. A department without a place is only in the list. */
const SLOTS: Record<string, [number, number]> = {
  sales: [0, 0],
  deals: [0, 1],
  marketing: [0, 2],
  customer: [1, 2],
  trading: [2, 2],
  intelligence: [2, 1],
  backoffice: [2, 0],
  operations: [1, 0],
}
const ROWS = [0, 1, 2, 3, 4] // isometric rows, back to front

const STEP_Y = 56 // distance between two isometric rows
const TOP = 88 // ground line of the back row
const HEIGHT = 372
const FLOOR = 8 // height of one floor, gap included
const FLOOR_GAP = 1.5
const MAX_TOWER = 48 // a tower with more than six agents gets thinner floors instead of covering its neighbours
const PLATE = 20 // thickness of the knowledge-base plate

/** Share of the scroll distance a layer stays behind; the front row moves with the page. */
const DEPTH = { sky: 0.25, plate: 0.05, row: (row: number) => (4 - row) * 0.025 }

const points = (...p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

function Layer({ id, depth, scrollY, children }: { id: string; depth: number; scrollY: SharedValue<number>; children: ReactNode }) {
  const { reducedMotion } = useTheme()
  const factor = reducedMotion ? 0 : depth
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(Math.max(scrollY.get(), 0), HEIGHT) * factor }] }))
  return (
    <Animated.View testID={`layer-${id}`} pointerEvents="box-none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT }, style]}>
      {children}
    </Animated.View>
  )
}

/** One isometric block, drawn around its ground point (0, 0). `a` and `b` are half its width and half its depth. */
function Block({ a, b, bottom, height, stroke, cap }: { a: number; b: number; bottom: number; height: number; stroke: string; cap?: string }) {
  const { c } = useTheme()
  const top = bottom - height
  return (
    <>
      <Polygon points={points([-a, bottom], [0, b + bottom], [0, b + top], [-a, top])} fill={c.raised} stroke={stroke} strokeWidth={0.75} />
      <Polygon points={points([a, bottom], [0, b + bottom], [0, b + top], [a, top])} fill={c.panel} stroke={stroke} strokeWidth={0.75} />
      <Polygon points={points([0, top - b], [a, top], [0, top + b], [-a, top])} fill={cap ?? c.raised} stroke={stroke} strokeWidth={0.75} />
    </>
  )
}

/** Agents of a department as floors, bottom to top: running first, so a working tower lights up from the ground. */
const floorsOf = (d: DepartmentSummary): AgentStatus[] => AGENT_STATUSES.flatMap((s) => Array<AgentStatus>(d.status[s] ?? 0).fill(s))

function describe(d: DepartmentSummary): string {
  const parts = [`${d.enabled} van ${d.total} agents aan`, ...AGENT_STATUSES.filter((s) => d.status[s] > 0).map((s) => `${d.status[s]} ${AGENT_STATUS[s]}`)]
  if (d.pending_approvals > 0) parts.push(`${d.pending_approvals} wacht op goedkeuring`)
  return `${d.name} op de kaart: ${parts.join(', ')}`
}

type Grid = { stepX: number; a: number; b: number; x: (row: number, col: number) => number; y: (row: number, col: number) => number }

/** Name and one line under a building. Hidden from screen readers: the tower itself and the list already say it. */
function Caption({ width, name, line, warn }: { width: number; name: string; line: string; warn?: boolean }) {
  return (
    <View aria-hidden style={{ width, alignItems: 'center' }}>
      <Txt kind="small" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 12, lineHeight: 14, fontWeight: '600' }}>
        {name}
      </Txt>
      <Txt kind="small" tone={warn ? 'warn' : 'muted'} numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 11, lineHeight: 13 }}>
        {line}
      </Txt>
    </View>
  )
}

function Tower({ d, grid }: { d: DepartmentSummary; grid: Grid }) {
  const { c } = useTheme()
  const { a, b, stepX } = grid
  const [row, col] = SLOTS[d.key]
  const floors = floorsOf(d)
  const pitch = Math.min(FLOOR, MAX_TOWER / Math.max(floors.length, 1))
  const lamps = statusColor(c)
  const roof = MAX_TOWER + b // from the ground point up to the top of the tallest tower
  // The front tower has no neighbours beside its caption, so its longer name gets the room.
  const captionWidth = row + col === 4 ? 150 : stepX * 1.4
  const pending = d.pending_approvals > 0
  return (
    // The touch areas are exactly one grid cell each, so neighbours never overlap.
    <Tap
      testID={`tower-${d.key}`}
      accessibilityLabel={describe(d)}
      onPress={() => router.push(`/company/${d.key}`)}
      style={{ position: 'absolute', left: grid.x(row, col) - stepX / 2, top: grid.y(row, col) - roof, width: stepX, height: STEP_Y * 2, alignItems: 'center' }}
    >
      <Svg width={stepX} height={roof + b + 1} viewBox={`${-stepX / 2} ${-roof} ${stepX} ${roof + b + 1}`}>
        {floors.map((status, i) => {
          const bottom = -i * pitch
          const mid = bottom - (pitch - FLOOR_GAP) / 2
          const last = i === floors.length - 1
          return (
            <G key={i} testID="floor">
              <Block a={a} b={b} bottom={bottom} height={pitch - FLOOR_GAP} stroke={c.lineStrong} cap={last ? (pending ? c.warn : c.lineStrong) : undefined} />
              <Line x1={-a + 3} y1={mid + (3 / a) * b} x2={-3} y2={mid + b - (3 / a) * b} stroke={lamps[status]} strokeWidth={2} />
              <Line x1={3} y1={mid + b - (3 / a) * b} x2={a - 3} y2={mid + (3 / a) * b} stroke={lamps[status]} strokeWidth={2} opacity={0.45} />
            </G>
          )
        })}
      </Svg>
      <Caption width={captionWidth} name={d.name} line={pending ? `${d.pending_approvals} wacht op jou` : `${d.enabled}/${d.total} aan`} warn={pending} />
    </Tap>
  )
}

function Core({ grid, claude }: { grid: Grid; claude: Company['claude'] }) {
  const { c } = useTheme()
  const a = grid.a * 0.62
  const b = grid.b * 0.62
  const height = 54
  const top = height + b + 1
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: grid.x(1, 1) - grid.stepX / 2, top: grid.y(1, 1) - top, width: grid.stepX, alignItems: 'center' }}>
      <Svg width={grid.stepX} height={top + grid.b} viewBox={`${-grid.stepX / 2} ${-top} ${grid.stepX} ${top + grid.b}`}>
        <Block a={a} b={b} bottom={0} height={height} stroke={c.signalLine} cap={c.text} />
        <Line x1={0} y1={b - 2} x2={0} y2={b - height + 2} stroke={c.text} strokeWidth={2.5} />
      </Svg>
      <Caption width={grid.stepX * 1.4} name="Claude" line={`${claude.agents_running} draaien`} />
    </View>
  )
}

/** The knowledge base carries everything; the lines on it run from Claude to each department. */
function Plate({ grid, width, departments }: { grid: Grid; width: number; departments: DepartmentSummary[] }) {
  const { c } = useTheme()
  const cx = grid.x(1, 1)
  const cy = grid.y(1, 1)
  const w = grid.stepX * 2.5
  const h = STEP_Y * 2.5
  const labelX = cx - w * 0.75
  return (
    <Svg width={width} height={HEIGHT}>
      <Polygon points={points([cx - w, cy], [cx, cy + h], [cx, cy + h + PLATE], [cx - w, cy + PLATE])} fill={c.raised} stroke={c.lineStrong} />
      <Polygon points={points([cx + w, cy], [cx, cy + h], [cx, cy + h + PLATE], [cx + w, cy + PLATE])} fill={c.panel} stroke={c.lineStrong} />
      <Polygon points={points([cx, cy - h], [cx + w, cy], [cx, cy + h], [cx - w, cy])} fill={c.panel} stroke={c.lineStrong} />
      {/* The cell borders, in both directions of the plate. */}
      {[-0.5, 0.5].map((k) => (
        <G key={k} stroke={c.line}>
          <Line x1={cx + (k + 1.25) * grid.stepX} y1={cy + (k - 1.25) * STEP_Y} x2={cx + (k - 1.25) * grid.stepX} y2={cy + (k + 1.25) * STEP_Y} />
          <Line x1={cx - (k + 1.25) * grid.stepX} y1={cy + (k - 1.25) * STEP_Y} x2={cx - (k - 1.25) * grid.stepX} y2={cy + (k + 1.25) * STEP_Y} />
        </G>
      ))}
      {departments.map((d) => (
        <Line key={d.key} x1={cx} y1={cy} x2={grid.x(...SLOTS[d.key])} y2={grid.y(...SLOTS[d.key])} stroke={c.signalLine} strokeWidth={1.25} />
      ))}
      {/* The free corner under the plate keeps its name clear of the captions; the line points at the plate. */}
      <Line x1={labelX} y1={HEIGHT - 26} x2={labelX} y2={cy + ((labelX - cx + w) / w) * h + PLATE} stroke={c.lineControl} />
      <SvgText x={space.md} y={HEIGHT - 13} fill={c.muted} fontFamily="monospace" fontSize={10} letterSpacing={2}>
        KENNISBANK
      </SvgText>
    </Svg>
  )
}

/** Far skyline: [height, width] of each block, in a fixed order so it never flickers between renders. */
const SKYLINE: [number, number][] = [[34, 20], [58, 14], [44, 26], [72, 16], [40, 22], [28, 18], [52, 12], [36, 28], [64, 18], [46, 20], [78, 14], [38, 24], [56, 16], [30, 22], [48, 18]]

function Sky({ width }: { width: number }) {
  const { c } = useTheme()
  const total = SKYLINE.reduce((sum, [, w]) => sum + w, 0)
  const scale = width / total
  let x = 0
  return (
    <Svg width={width} height={HEIGHT}>
      {SKYLINE.map(([h, w], i) => {
        const left = x
        x += w * scale
        return <Rect key={i} x={left} y={104 - h} width={w * scale - 3} height={h + 60} fill={c.ink} stroke={c.line} strokeWidth={0.75} />
      })}
    </Svg>
  )
}

export function CompanyMap({ departments, claude, scrollY }: { departments: DepartmentSummary[]; claude: Company['claude']; scrollY: SharedValue<number> }) {
  const { c } = useTheme()
  const window = useWindowDimensions()
  const width = Math.min(window.width - space.gutter * 2, 520) - 2 // minus the border
  const stepX = Math.min(width / 5.1, 90)
  const a = stepX * 0.33
  const grid: Grid = {
    stepX,
    a,
    b: (a * STEP_Y) / stepX,
    x: (row, col) => width / 2 + (col - row) * stepX,
    y: (row, col) => TOP + (row + col) * STEP_Y,
  }
  const placed = departments.filter((d) => Object.hasOwn(SLOTS, d.key))
  const lamps = statusColor(c)
  return (
    <View style={{ gap: space.sm }}>
      <View
        testID="company-map"
        style={{ alignSelf: 'center', width: width + 2, height: HEIGHT + 2, overflow: 'hidden', borderWidth: 1, borderColor: c.line, borderRadius: radius.panel, backgroundColor: c.void }}
      >
        <Layer id="sky" depth={DEPTH.sky} scrollY={scrollY}>
          <Sky width={width} />
        </Layer>
        <Layer id="plate" depth={DEPTH.plate} scrollY={scrollY}>
          <Plate grid={grid} width={width} departments={placed} />
        </Layer>
        {ROWS.map((row) => (
          <Layer key={row} id={`row-${row}`} depth={DEPTH.row(row)} scrollY={scrollY}>
            {row === 2 && <Core grid={grid} claude={claude} />}
            {placed
              .filter((d) => SLOTS[d.key][0] + SLOTS[d.key][1] === row)
              .map((d) => (
                <Tower key={d.key} d={d} grid={grid} />
              ))}
          </Layer>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.xs }}>
        <Txt kind="small" tone="muted">Elke verdieping is een agent:</Txt>
        {AGENT_STATUSES.map((s) => (
          <Status key={s} tone="soft" dot={lamps[s]}>
            {AGENT_STATUS[s]}
          </Status>
        ))}
      </View>
    </View>
  )
}
