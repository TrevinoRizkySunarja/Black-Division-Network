import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BufferGeometry, Group, Scene } from 'three'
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
import { compileFor, type World } from './world'

export type { AgentDot, HQState } from './state'

// asked for as soon as this file is there, long before the first frame
if (typeof window !== 'undefined') void loadBase()

type Props = {
  state: HQState
  onSelect?: (key: DeptKey) => void
  onHover?: (key: DeptKey | null) => void
  /** the base has come out of the dark */
  onArrive?: () => void
}

/**
 * The hidden base, for use inside a <Stage> (or any <Canvas>). The picture depends only on `state`, plus a clock
 * for ambient movement, so scrubbing a timeline back rewinds it exactly. A new `state` object costs one frame and
 * no re-render of the parts. Water, sky and fog are there at once; the base comes out of the dark when its model is in.
 */
export function HQScene({ state, onSelect, onHover, onArrive }: Props) {
  const { frame, world } = useHQFrame(state)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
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
  // Shaders first, picture after: made while drawing, they would hold the page for a second or more.
  const root = useRef<Group>(null)
  useEffect(() => {
    if (!root.current) return
    let gone = false
    world.root = root.current
    const make = (what: Scene) => compileFor(world, gl, mirrors.water.target, what, camera)
    void Promise.all([world.surfaces, make(scene), ...[...world.apart].map(make)]).then(([drawn]) => {
      if (gone || !drawn || !root.current) return
      root.current.visible = true
      world.awake = true
      gl.shadowMap.needsUpdate = true
      invalidate()
    })
    return () => { gone = true }
  }, [world, gl, scene, camera, mirrors, invalidate])
  return (
    <group ref={root} visible={false}>
      <Atmosphere frame={frame} world={world} />
      <Base frame={frame} world={world} deck={mirrors.deck} geometry={geometry} onSelect={onSelect} onHover={onHover} />
      <Water frame={frame} world={world} mirror={mirrors.water} />
      <Arrived world={world} then={onArrive}>
        <ToolsHalo frame={frame} />
        <Conduits frame={frame} />
      </Arrived>
      <AgentNodes frame={frame} />
      <Fog frame={frame} world={world} geometry={geometry} />
      <Labels frame={frame} />
    </group>
  )
}

/** What hangs on the mast waits for the mast. */
function Arrived({ world, then, children }: { world: World; then?: () => void; children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame(() => {
    const there = world.uniforms.uArrive.value > 0.3
    if (!group.current || group.current.visible === there) return
    group.current.visible = there
    if (there) then?.()
  }, -1)
  return <group ref={group} visible={false}>{children}</group>
}
