import { clamp01, type DeptKey } from '../layout'

export type AgentDot = {
  key: string
  name: string
  status: 'running' | 'ready' | 'needs_tool'
  enabled: boolean
  locked: boolean
}

export type HQState = {
  /** 0..1, lights the halo nodes in order */
  toolsLit: number
  /** 0..1, light runs down the conduits, then the core ignites */
  coreFlow: number
  /** 0..1 per tower */
  activation: Partial<Record<DeptKey, number>>
  /** 0..1, night to 07:00 */
  dawn: number
  /** the opened tower */
  focus: DeptKey | null
  /** 0..1, the decks of the focused tower separate */
  openness: number
  /** nodes on the decks of the focused tower, and the colour of every status strip */
  agents?: Partial<Record<DeptKey, AgentDot[]>>
  /** number of approvals waiting, per tower */
  pending?: Partial<Record<DeptKey, number>>
  /** the floor conduit to this tower pulses */
  pulse?: DeptKey | null
  /** every status strip in the colour of its own world, for the public site; without it the strips show status */
  colours?: boolean
  /** departments that are locked for this person: no light of their own */
  shut?: Partial<Record<DeptKey, boolean>>
  /** 0..1, the names in the scene; left out they are on */
  names?: number
  /** tier of the film (worlds/film/quality.ts); left out the device decides */
  quality?: number
}

export const defaultHQState: HQState = {
  toolsLit: 0,
  coreFlow: 0,
  activation: {},
  dawn: 0,
  focus: null,
  openness: 0,
}

export type StripStatus = 'running' | 'ready' | 'needs_tool' | 'off'

/** One status per tower: what needs attention wins. Without agent data the strip stays neutral. */
export function towerStatus(agents: AgentDot[] | undefined): StripStatus {
  if (!agents?.length) return 'ready'
  const on = agents.filter((a) => a.enabled)
  if (!on.length) return 'off'
  if (on.some((a) => a.status === 'needs_tool')) return 'needs_tool'
  if (on.some((a) => a.status === 'running')) return 'running'
  return 'ready'
}

const NODE_INTENSITY = { running: 2.0, ready: 1.0, needs_tool: 2.0 } as const
export const agentIntensity = (a: AgentDot) => NODE_INTENSITY[a.status] * (a.enabled ? 1 : 0.4)

/** Brightness of item i of n while a 0..1 slider lights them one after another. */
export const rampAt = (t: number, i: number, n: number) => clamp01(clamp01(t) * n - i)
