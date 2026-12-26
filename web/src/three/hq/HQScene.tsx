import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BufferGeometry, Group } from 'three'
import type { DeptKey } from '../layout'
import { AgentNodes } from './AgentNodes'
import { Atmosphere } from './Atmosphere'
import { Base } from './Base'
import { Conduits } from './Conduits'
import { Fog } from './Fog'
import { useHQFrame } from './frame'
import { Labels } from './Labels'
import { loadBase } from './model'
import type { HQState } from './state'
import { ToolsHalo } from './ToolsHalo'
import { useReflection } from './useReflection'
import { Water } from './Water'
import type { World } from './world'

export type { AgentDot, HQState } from './state'

// asked for as soon as this file is there, long before the first frame
if (typeof window !== 'undefined') void loadBase()

type Props = {
  state: HQState
  onSelect?: (key: DeptKey) => void
  onHover?: (key: DeptKey | null) => void
}

/**
 * The hidden base, for use inside a <Stage> (or any <Canvas>). The picture depends only on `state`, plus a clock
 * for ambient movement, so scrubbing a timeline back rewinds it exactly. A new `state` object costs one frame and
 * no re-render of the parts. Water, sky and fog are there at once; the base comes out of the dark when its model is in.
 */
export function HQScene({ state, onSelect, onHover }: Props) {
  const { frame, world } = useHQFrame(state)
  const invalidate = useThree((s) => s.invalidate)
  const [geometry, setGeometry] = useState<BufferGeometry | null>(null)
  useEffect(() => {
    let gone = false
    void loadBase().then((g) => {
      if (gone) return
      setGeometry(g)
      invalidate()
    })
    return () => { gone = true }
  }, [world, invalidate])
  const mirrors = useReflection(frame)
  return (
    <>
      <Atmosphere frame={frame} world={world} />
      <Base frame={frame} world={world} deck={mirrors.deck} geometry={geometry} onSelect={onSelect} onHover={onHover} />
      <Water frame={frame} world={world} mirror={mirrors.water} />
      <Arrived world={world}>
        <ToolsHalo frame={frame} />
        <Conduits frame={frame} />
      </Arrived>
      <AgentNodes frame={frame} />
      <Fog frame={frame} world={world} geometry={geometry} />
      <Labels frame={frame} />
    </>
  )
}

/** What hangs on the mast waits for the mast. */
function Arrived({ world, children }: { world: World; children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame(() => { if (group.current) group.current.visible = world.uniforms.uArrive.value > 0.3 }, -1)
  return <group ref={group} visible={false}>{children}</group>
}
