import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { CameraRig } from '../camera/CameraRig'
import { POSES, towerPose, type Pose } from '../camera/poses'
import { HQScene, type AgentDot, type HQState } from '../hq/HQScene'
import { defaultHQState } from '../hq/state'
import { DEPARTMENTS, type DeptKey } from '../layout'
import { Stage } from '../Stage'

/** Dev only, at /lab/hq. Tooling text is English on purpose; it is never shipped. */

type PoseName = keyof typeof POSES | DeptKey
type Stats = { calls: number; triangles: number; points: number; lines: number; fps: number; frames: number; programs: number; geometries: number; textures: number }
type LabHandle = {
  stats: Stats
  set: (patch: Partial<HQState>) => void
  pose: (name: PoseName) => void
  offset: (value: [number, number]) => void
  ui: (on: boolean) => void
  /** 0 makes the camera jump, for stills */
  smooth: (value: number) => void
  /** draw now, also in a hidden tab, and return a PNG data URL */
  capture: () => string
  /** average milliseconds per full frame, GPU included */
  measure: (frames?: number) => number
}
declare global {
  interface Window { __hq?: LabHandle }
}

const on = (value: number) => Object.fromEntries(DEPARTMENTS.map((d) => [d.key, value])) as Record<DeptKey, number>

const agent = (key: string, name: string, status: AgentDot['status'], locked = false, enabled = true): AgentDot =>
  ({ key, name, status, locked, enabled })
const SAMPLE: Partial<Record<DeptKey, AgentDot[]>> = {
  sales: [agent('p', 'Prospector', 'needs_tool'), agent('s', 'Scorer', 'ready'), agent('o', 'Opener', 'ready'), agent('d', 'Demo', 'ready'), agent('l', 'Logger', 'ready')],
  customer: [agent('t', 'Tracker', 'running', true), agent('p', 'Predictor', 'running', true), agent('c', 'Commander', 'running', true), agent('r', 'Triage', 'ready'), agent('u', 'Pulse', 'ready')],
  intelligence: [agent('a', 'Analyst', 'ready'), agent('p', 'Profiler', 'needs_tool'), agent('r', 'Pricer', 'needs_tool'), agent('w', 'Watcher', 'needs_tool'), agent('v', 'Vetter', 'ready')],
  trading: [agent('e', 'Entry', 'running'), agent('s', 'Scalper', 'running', false, false), agent('h', 'Hedge', 'running'), agent('r', 'Risk', 'running', true), agent('x', 'Exit', 'running'), agent('n', 'News', 'running', true)],
  deals: [agent('s', 'Scheduler', 'needs_tool'), agent('p', 'Proposer', 'ready'), agent('f', 'Follower', 'ready'), agent('c', 'Contract', 'ready'), agent('i', 'Pipeline', 'ready')],
}

export function HQLab() {
  const [state, setState] = useState<HQState>({ ...defaultHQState, toolsLit: 1, coreFlow: 1, activation: on(1), agents: SAMPLE })
  const [pose, setPose] = useState<PoseName>('overview')
  const [offset, setOffset] = useState<[number, number]>([0, 0])
  const [ui, setUi] = useState(true)
  const tools = useRef<Pick<LabHandle, 'capture' | 'measure'>>({ capture: () => '', measure: () => 0 })
  const [smooth, setSmooth] = useState(4)
  const stats = useRef<Stats>({ calls: 0, triangles: 0, points: 0, lines: 0, fps: 0, frames: 0, programs: 0, geometries: 0, textures: 0 })
  const goal: Pose = useMemo(() => (pose in POSES ? POSES[pose as keyof typeof POSES] : towerPose(pose as DeptKey)), [pose])
  const patch = (p: Partial<HQState>) => setState((s) => ({ ...s, ...p }))

  useEffect(() => {
    window.__hq = { stats: stats.current, set: patch, pose: setPose, offset: setOffset, ui: setUi, smooth: setSmooth, capture: () => tools.current.capture(), measure: (n) => tools.current.measure(n) }
    return () => { delete window.__hq }
  }, [])

  const slider = (label: string, value: number, change: (v: number) => void) => (
    <label key={label} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2">
      <span>{label}</span>
      <input type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => change(Number(e.target.value))} />
      <span className="text-right tabular-nums">{value.toFixed(2)}</span>
    </label>
  )
  const select = (label: string, value: string, options: string[], change: (v: string) => void) => (
    <label className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
      <span>{label}</span>
      <select className="rounded-control border border-line-control bg-raised px-1 py-0.5" value={value} onChange={(e) => change(e.target.value)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  )
  const keys = DEPARTMENTS.map((d) => d.key)

  return (
    <main className="relative h-svh w-full overflow-hidden bg-void">
      <Stage
        className="absolute inset-0"
        label="Hoofdkantoor in 3D"
        fallback={<p className="p-8">No WebGL: fallback shown.</p>}
        onPointerMissed={() => { patch({ focus: null, openness: 0 }); setPose('overview') }}
      >
        <CameraRig pose={goal} offset={offset} smoothing={smooth} />
        <HQScene
          state={state}
          onSelect={(key) => { patch({ focus: key, openness: 1 }); setPose(key) }}
          onHover={() => {}}
        />
        <Probe stats={stats.current} tools={tools} />
      </Stage>
      {ui && (
        <form className="absolute right-3 top-3 grid w-72 gap-1.5 rounded-panel border border-line bg-panel p-3 font-mono text-[11px] text-soft">
          {select('pose', pose, [...Object.keys(POSES), ...keys], (v) => setPose(v as PoseName))}
          {slider('toolsLit', state.toolsLit, (v) => patch({ toolsLit: v }))}
          {slider('coreFlow', state.coreFlow, (v) => patch({ coreFlow: v }))}
          {slider('dawn', state.dawn, (v) => patch({ dawn: v }))}
          {slider('openness', state.openness, (v) => patch({ openness: v }))}
          {select('focus', state.focus ?? 'none', ['none', ...keys], (v) => patch({ focus: v === 'none' ? null : (v as DeptKey) }))}
          {select('pulse', state.pulse ?? 'none', ['none', ...keys], (v) => patch({ pulse: v === 'none' ? null : (v as DeptKey) }))}
          {select('pending', keys.find((k) => state.pending?.[k]) ?? 'none', ['none', ...keys], (v) => patch({ pending: v === 'none' ? {} : { [v]: 1 } }))}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!state.agents} onChange={(e) => patch({ agents: e.target.checked ? SAMPLE : undefined })} />
            sample agents
          </label>
          <hr className="border-line" />
          {keys.map((k) => slider(k, state.activation[k] ?? 0, (v) => patch({ activation: { ...state.activation, [k]: v } })))}
          <Readout stats={stats.current} />
        </form>
      )}
    </main>
  )
}

/** Adds up every pass of a frame: shadows, mirror, scene and post-processing. */
function Probe({ stats, tools }: { stats: Stats; tools: RefObject<Pick<LabHandle, 'capture' | 'measure'>> }) {
  const advance = useThree((s) => s.advance)
  const gl = useThree((s) => s.gl)
  const window1 = useRef({ start: 0, frames: 0 })
  useEffect(() => {
    gl.info.autoReset = false
    return () => { gl.info.autoReset = true }
  }, [gl])
  useFrame(() => {
    const { render, memory, programs } = gl.info
    if (render.calls) {
      Object.assign(stats, {
        calls: render.calls, triangles: render.triangles, points: render.points, lines: render.lines,
        programs: programs?.length ?? 0, geometries: memory.geometries, textures: memory.textures,
      })
    }
    gl.info.reset()
    stats.frames += 1
    const now = performance.now()
    const w = window1.current
    w.frames += 1
    if (now - w.start > 1000) {
      stats.fps = Math.round((w.frames * 1000) / (now - w.start))
      w.start = now
      w.frames = 0
    }
  }, -10)
  useEffect(() => {
    const draw = () => advance(performance.now() / 1000)
    tools.current = {
      capture() {
        for (let i = 0; i < 3; i++) draw()
        return gl.domElement.toDataURL('image/png')
      },
      measure(frames = 60) {
        const context = gl.getContext()
        const pixel = new Uint8Array(4)
        const wait = () => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel)
        draw()
        wait()
        const start = performance.now()
        for (let i = 0; i < frames; i++) draw()
        wait()
        return (performance.now() - start) / frames
      },
    }
  }, [advance, gl, tools])
  return null
}

function Readout({ stats }: { stats: Stats }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500)
    return () => clearInterval(id)
  }, [])
  return <output className="text-muted">{stats.calls} calls, {Math.round(stats.triangles / 1000)}k tris, {stats.fps} fps</output>
}
