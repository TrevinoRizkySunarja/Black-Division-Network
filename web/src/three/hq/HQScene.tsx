import type { DeptKey } from '../layout'
import { AgentNodes } from './AgentNodes'
import { Atmosphere } from './Atmosphere'
import { Conduits } from './Conduits'
import { Core } from './Core'
import { Foundation } from './Foundation'
import { useHQFrame } from './frame'
import { Labels } from './Labels'
import type { HQState } from './state'
import { ToolsHalo } from './ToolsHalo'
import { Towers } from './Tower'

export type { AgentDot, HQState } from './state'

type Props = {
  state: HQState
  onSelect?: (key: DeptKey) => void
  onHover?: (key: DeptKey | null) => void
}

/**
 * The headquarters, for use inside a <Stage> (or any <Canvas>). The picture depends only on `state`, plus a clock
 * for ambient movement, so scrubbing a timeline back rewinds it exactly. A new `state` object costs one frame and
 * no re-render of the parts.
 */
export function HQScene({ state, onSelect, onHover }: Props) {
  const frame = useHQFrame(state)
  return (
    <>
      <Atmosphere frame={frame} />
      <Foundation frame={frame} />
      <Core frame={frame} />
      <Towers frame={frame} onSelect={onSelect} onHover={onHover} />
      <ToolsHalo frame={frame} />
      <Conduits frame={frame} />
      <AgentNodes frame={frame} />
      <Labels frame={frame} />
    </>
  )
}
