import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg'
import { hitSize, radius, space, useTheme } from '../lib/theme'
import { AGENT_STATUS, AGENT_STATUSES, statusColor } from './companyMeta'
import { accentOf, DEPARTMENTS } from './departments'
import { isLocked, type AgentStatus, type Company, type DepartmentSummary, type LockedDepartment } from './types'
import { Status, Tap, Txt } from './ui'

/*
 * The company as a 2.5D drawing: an isometric plate of 4 by 3 (the knowledge base) with Claude in the middle and a
 * tower per department around it, with a roof in the department's own colour. One floor is one agent; its strip shows
 * the agent's status. The department list below the map has the same information and the same links.
 */

/** Place on the plate: [row, column], clockwise from the back in site order. A department without a place is only in the list. */
const SLOTS: Record<string, [number, number]> = {
  chatbots: [0, 0],
  software: [0, 1],
  growth: [0, 2],
  admin: [1, 2],
  ads: [2, 2],
  faceless: [3, 1],
  data: [3, 0],
  books: [2, 0],
  trading: [1, 0],
}
const CORE: [number, number] = [1, 1] // Claude, with an open square in front so its name stays readable
const FREE: [number, number] = [3, 2] // the front cell stays open and carries the name of the plate
const ROWS = [0, 1, 2, 3, 4] // isometric rows with towers, back to front

const STEP_Y = 56 // distance between two isometric rows
const TOP = 88 // ground line of the back row
const HEIGHT = 430
const FLOOR = 8 // height of one floor, gap included
const FLOOR_GAP = 1.5
const MAX_TOWER = 48 // a tower with more than six agents gets thinner floors instead of covering its neighbours
const PLATE = 20 // thickness of the knowledge-base plate
const ACROSS = 6 // width of the plate in steps
const PLATE_MARGIN = 0.25 // how far the plate runs on past the ground points of the outer towers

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
      <Txt kind="small" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15} style={{ fontSize: 12, lineHeight: 14, fontWeight: '600' }}>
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
  const accent = accentOf(d, c.lineStrong)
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
              <Block a={a} b={b} bottom={bottom} height={pitch - FLOOR_GAP} stroke={c.lineStrong} cap={last ? accent : undefined} />
              <Line x1={-a + 3} y1={mid + (3 / a) * b} x2={-3} y2={mid + b - (3 / a) * b} stroke={lamps[status]} strokeWidth={2} />
              <Line x1={3} y1={mid + b - (3 / a) * b} x2={a - 3} y2={mid + (3 / a) * b} stroke={lamps[status]} strokeWidth={2} opacity={0.45} />
            </G>
          )
        })}
        {/* A lamp on the roof: something here waits for the owner. The caption says so in words. */}
        {pending && <Circle testID="pending-lamp" cx={0} cy={-floors.length * pitch - 1} r={3.5} fill={c.warn} stroke={c.void} />}
      </Svg>
      <Caption width={stepX * 1.4} name={DEPARTMENTS.find((x) => x.key === d.key)?.short ?? d.name} line={pending ? `${d.pending_approvals} wacht op jou` : `${d.enabled}/${d.total} aan`} warn={pending} />
    </Tap>
  )
}

/** A department without access: one dark floor and no way in, so the plate has no hole and the drawing no false promise. */
function LockedTower({ d, grid }: { d: LockedDepartment; grid: Grid }) {
  const { c } = useTheme()
  const { a, b, stepX } = grid
  const [row, col] = SLOTS[d.key]
  const roof = FLOOR + b
  return (
    <View
      testID={`tower-${d.key}`}
      accessible
      accessibilityLabel={`${d.name} op de kaart: op slot`}
      style={{ position: 'absolute', left: grid.x(row, col) - stepX / 2, top: grid.y(row, col) - roof, width: stepX, alignItems: 'center' }}
    >
      <Svg width={stepX} height={roof + b + 1} viewBox={`${-stepX / 2} ${-roof} ${stepX} ${roof + b + 1}`}>
        <Block a={a} b={b} bottom={0} height={FLOOR} stroke={c.lineStrong} cap={c.panel} />
      </Svg>
      <Caption width={stepX * 1.4} name={DEPARTMENTS.find((x) => x.key === d.key)?.short ?? d.name} line="op slot" />
    </View>
  )
}

function Core({ grid, claude }: { grid: Grid; claude: Company['claude'] }) {
  const { c } = useTheme()
  const a = grid.a * 0.62
  const b = grid.b * 0.62
  const height = 54
  const top = height + b + 1
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: grid.x(...CORE) - grid.stepX / 2, top: grid.y(...CORE) - top, width: grid.stepX, alignItems: 'center' }}>
      <Svg width={grid.stepX} height={top + grid.b} viewBox={`${-grid.stepX / 2} ${-top} ${grid.stepX} ${top + grid.b}`}>
        <Block a={a} b={b} bottom={0} height={height} stroke={c.signalLine} cap={c.text} />
        <Line x1={0} y1={b - 2} x2={0} y2={b - height + 2} stroke={c.text} strokeWidth={2.5} />
      </Svg>
      <Caption width={grid.stepX * 1.4} name="Claude" line={`${claude.agents_running} draaien`} />
    </View>
  )
}

/** The knowledge base carries everything; the lines on it run from Claude to each department. */
function Plate({ grid, width, departments }: { grid: Grid; width: number; departments: (DepartmentSummary | LockedDepartment)[] }) {
  const { c } = useTheme()
  const at = (row: number, col: number, down = 0): [number, number] => [grid.x(row, col), grid.y(row, col) + down]
  const [first, lastRow, lastCol] = [-PLATE_MARGIN, 3 + PLATE_MARGIN, 2 + PLATE_MARGIN]
  const back = at(first, first)
  const right = (down = 0) => at(first, lastCol, down)
  const front = (down = 0) => at(lastRow, lastCol, down)
  const left = (down = 0) => at(lastRow, first, down)
  const line = (from: [number, number], to: [number, number]) => ({ x1: from[0], y1: from[1], x2: to[0], y2: to[1] })
  const [nameX, nameY] = at(...FREE)
  return (
    <Svg width={width} height={HEIGHT}>
      <Polygon points={points(left(), front(), front(PLATE), left(PLATE))} fill={c.raised} stroke={c.lineStrong} />
      <Polygon points={points(right(), front(), front(PLATE), right(PLATE))} fill={c.panel} stroke={c.lineStrong} />
      <Polygon points={points(back, right(), front(), left())} fill={c.panel} stroke={c.lineStrong} />
      {/* The cell borders, in both directions of the plate. */}
      <G stroke={c.line}>
        {[0.5, 1.5, 2.5].map((row) => (
          <Line key={`row-${row}`} {...line(at(row, first), at(row, lastCol))} />
        ))}
        {[0.5, 1.5].map((col) => (
          <Line key={`col-${col}`} {...line(at(first, col), at(lastRow, col))} />
        ))}
      </G>
      {departments.map((d) => (
        <Line key={d.key} {...line(at(...CORE), at(...SLOTS[d.key]))} stroke={accentOf(d, c.signalLine)} strokeOpacity={isLocked(d) ? 0.2 : 0.6} strokeWidth={1.25} />
      ))}
      <SvgText x={nameX} y={nameY + 4} textAnchor="middle" fill={c.muted} fontFamily="monospace" fontSize={10} letterSpacing={2}>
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

export function CompanyMap({ departments, claude, scrollY }: { departments: Company['departments']; claude: Company['claude']; scrollY: SharedValue<number> }) {
  const { c } = useTheme()
  const window = useWindowDimensions()
  const width = Math.min(window.width - space.gutter * 2, 520) - 2 // minus the border
  // One step is also the width of a touch area; on the narrowest phones the plate loses a few pixels before the targets do.
  const stepX = Math.max(hitSize, Math.min(width / (ACROSS + 0.1), 84))
  const a = stepX * 0.33
  const grid: Grid = {
    stepX,
    a,
    b: (a * STEP_Y) / stepX,
    x: (row, col) => width / 2 + (col - row + 0.5) * stepX,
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
            {placed
              .filter((d) => SLOTS[d.key][0] + SLOTS[d.key][1] === row)
              .map((d) => (isLocked(d) ? <LockedTower key={d.key} d={d} grid={grid} /> : <Tower key={d.key} d={d} grid={grid} />))}
            {row === 2 && <Core grid={grid} claude={claude} />}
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
