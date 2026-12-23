import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { towerAngle } from '../layout'
import { MAT, STATUS } from '../materials'
import { MAX_AGENTS, agentPlace } from './agentPlace'
import { Builder, ngon, rect } from './builder'
import type { FrameRef } from './frame'
import { agentIntensity } from './state'

function buildNode() {
  const b = new Builder()
  const tone: number[] = []
  const part = (value: number, add: () => void) => {
    const from = b.triangles
    add()
    for (let i = 0; i < (b.triangles - from) * 2; i++) tone.push(value, value, value)
  }
  part(0.05, () => b.plate(ngon(12, 0.05), 0, 0.055, 0.008))
  part(1, () => b.walls(ngon(12, 0.036), 0.055, 0.2))
  part(0.05, () => b.plate(ngon(12, 0.05), 0.2, 0.226, 0.008))
  const g = b.build()
  g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3))
  return g
}
function buildFoot() {
  const b = new Builder()
  b.walls(ngon(20, 0.105), 0, 0.012)
  b.ring(ngon(20, 0.088), ngon(20, 0.105), 0.012)
  return b.build()
}
/** A square bracket around the node: this agent can't be switched off. */
function buildLock() {
  const b = new Builder()
  for (const y of [0.075, 0.2]) {
    b.walls(rect(0.2, 0.2, 0.03), y, y + 0.014)
    b.ring(rect(0.172, 0.172, 0.026), rect(0.2, 0.2, 0.03), y + 0.014)
  }
  return b.build()
}

/** The agents of the opened department, as small lamps on its decks. Three instanced draws. */
export const AgentNodes = memo(function AgentNodes({ frame }: { frame: FrameRef }) {
  const nodes = useRef<THREE.InstancedMesh>(null)
  const feet = useRef<THREE.InstancedMesh>(null)
  const locks = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => ({
    node: buildNode(),
    foot: buildFoot(),
    lock: buildLock(),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial(),
    bracket: new THREE.MeshBasicMaterial({ color: MAT.coreColumn.emissive, side: THREE.DoubleSide }),
    m: new THREE.Matrix4(),
    c: new THREE.Color(),
  }), [])
  useEffect(() => () => {
    for (const p of [parts.node, parts.foot, parts.lock, parts.lamp, parts.glow, parts.bracket]) p.dispose()
  }, [parts])

  useFrame(() => {
    const { state, lift, open, time } = frame.current
    const n = nodes.current
    const f = feet.current
    const l = locks.current
    if (!n || !f || !l) return
    const dept = state.focus
    const agents = (dept && open > 0 && state.agents?.[dept]) || []
    const count = Math.min(agents.length, MAX_AGENTS)
    n.count = f.count = count
    n.visible = f.visible = count > 0
    let locked = 0
    for (let i = 0; i < count; i++) {
      const agent = agents[i]
      const p = agentPlace(dept!, i, count, lift)
      const s = Math.max(p.shown, 1e-4)
      parts.m.makeRotationY(towerAngle(dept!)).scale(new THREE.Vector3(s, s, s)).setPosition(p.x, p.y, p.z)
      n.setMatrixAt(i, parts.m)
      f.setMatrixAt(i, parts.m)
      if (agent.locked) l.setMatrixAt(locked++, parts.m)
      const breathe = agent.status === 'running' && agent.enabled ? 1 + 0.13 * Math.sin(time * 2.6 + i) : 1
      parts.c.set(STATUS[agent.status].color)
      n.setColorAt(i, parts.c.clone().multiplyScalar(agentIntensity(agent) * breathe))
      f.setColorAt(i, parts.c.multiplyScalar(agent.enabled ? 0.45 : 0.2))
    }
    l.count = locked
    l.visible = locked > 0
    for (const mesh of [n, f, l]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, -1)

  return (
    <>
      <instancedMesh ref={nodes} args={[parts.node, parts.lamp, MAX_AGENTS]} frustumCulled={false} visible={false} />
      <instancedMesh ref={feet} args={[parts.foot, parts.glow, MAX_AGENTS]} frustumCulled={false} visible={false} />
      <instancedMesh ref={locks} args={[parts.lock, parts.bracket, MAX_AGENTS]} frustumCulled={false} visible={false} />
    </>
  )
})
