import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { DEPARTMENTS, TOWER_HEIGHTS, towerPosition, type DeptKey } from '../layout'
import { REFLECT_MASK } from '../materials'
import { createBaseMaterial, createBaseShadow } from './baseMaterial'
import type { FrameRef } from './frame'
import { BASE_QUALITY } from './quality'
import type { Mirror } from './useReflection'
import type { World } from './world'

type Props = {
  frame: FrameRef
  onSelect?: (key: DeptKey) => void
  onHover?: (key: DeptKey | null) => void
}

/** Rock, decks, command post, nine modules and everything between them: one mesh to draw, plus nine boxes to point at. */
export const Base = memo(function Base({ frame, world, deck, geometry, onSelect, onHover }: Props & {
  world: World
  deck: Mirror
  geometry: THREE.BufferGeometry | null
}) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  // shadow samples are part of the shader, so they follow the tier the scene starts with
  const quality = BASE_QUALITY[frame.current.state.quality ?? frame.current.quality]
  const parts = useMemo(
    () => ({ material: createBaseMaterial(world, quality.shadowTaps, quality.caustics), shadow: createBaseShadow(world) }),
    [world, quality],
  )
  useEffect(() => () => {
    parts.material.dispose()
    parts.shadow.dispose()
  }, [parts])

  // The shader is made next to the picture, not in it: the water and the sky keep moving meanwhile. It is drawn into
  // a mirror and into the film or the composer, never straight to the screen, and it is made for that.
  const mesh = useRef<THREE.Mesh>(null)
  useEffect(() => {
    if (!geometry || !mesh.current) return
    let gone = false
    const before = gl.getRenderTarget()
    gl.setRenderTarget(deck.target)
    const made = gl.compileAsync(mesh.current, camera, scene)
    gl.setRenderTarget(before)
    void made.catch(() => null).then(() => {
      if (gone || !mesh.current) return
      mesh.current.visible = true
      world.arrived = true
      // the shadow map stands still, so it has to hear when the shape that throws the shadows is there
      gl.shadowMap.needsUpdate = true
      invalidate()
    })
    return () => { gone = true }
  }, [geometry, parts, gl, scene, camera, deck, world, invalidate])

  useFrame(() => {
    const u = parts.material.userData.extra
    u.uMirror.value = deck.target.texture
    u.uMirrorMatrix.value = deck.matrix
    u.uMirrorOn.value = BASE_QUALITY[frame.current.quality].deck ? 1 : 0
  }, -1)

  return (
    <>
      {geometry && (
        <mesh
          ref={mesh}
          visible={world.arrived}
          geometry={geometry}
          material={parts.material}
          customDepthMaterial={parts.shadow}
          dispose={null}
          castShadow
          receiveShadow
          frustumCulled={false}
          raycast={() => null}
          layers-mask={REFLECT_MASK}
        />
      )}
      {(onSelect || onHover) && DEPARTMENTS.map(({ key }) => (
        <Target key={key} dept={key} frame={frame} onSelect={onSelect} onHover={onHover} />
      ))}
    </>
  )
})

const TARGET_BOX = new THREE.BoxGeometry(2.1, 1, 2.1).translate(0, 0.5, 0)
const TARGET_MATERIAL = new THREE.MeshBasicMaterial()

/** Invisible, so it costs no draw call; the raycaster still finds it. */
function Target({ dept, frame, onSelect, onHover }: Props & { dept: DeptKey }) {
  const canvas = useThree((s) => s.gl.domElement)
  const invalidate = useThree((s) => s.invalidate)
  const hover = (key: DeptKey | null) => {
    if (key === null && frame.current.hover !== dept) return
    frame.current.hover = key
    canvas.style.cursor = key && onSelect ? 'pointer' : ''
    onHover?.(key)
    invalidate()
  }
  useEffect(() => () => {
    if (frame.current.hover === dept) frame.current.hover = null
    canvas.style.cursor = ''
  }, [canvas, dept, frame])
  return (
    <mesh
      visible={false}
      geometry={TARGET_BOX}
      material={TARGET_MATERIAL}
      dispose={null}
      position={towerPosition(dept)}
      scale-y={TOWER_HEIGHTS[dept] + 0.2}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); hover(dept) }}
      onPointerOut={() => hover(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation()
        if (e.delta < 8) onSelect?.(dept)
      }}
    />
  )
}
