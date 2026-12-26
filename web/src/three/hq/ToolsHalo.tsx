import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HALO_CENTRE, HALO_HEIGHT, HALO_RADIUS as RADIUS, TOOLS } from '../layout'
import { MAT, REFLECT_MASK, color, glow } from '../materials'
import { Builder, inset, rect } from './builder'
import type { FrameRef } from './frame'
import { rampAt } from './state'

const METAL = 0
const LENS = 1
/** drawn at this size and then scaled to the ring of the plan */
const HALO_RADIUS = 2.6

function buildHalo() {
  const b = new Builder()
  const segments = 96
  /** a hoop with a flat, rectangular section */
  const hoop = (r: number, w: number, y0: number, y1: number) => {
    const at = (rad: number, i: number): [number, number] => {
      const a = (i / segments) * Math.PI * 2
      return [Math.sin(a) * rad, Math.cos(a) * rad]
    }
    for (let i = 0; i < segments; i++) {
      const o0 = at(r + w / 2, i)
      const o1 = at(r + w / 2, i + 1)
      const n0 = at(r - w / 2, i)
      const n1 = at(r - w / 2, i + 1)
      const m = at(1, i + 0.5)
      b.quad([o0[0], y0, o0[1]], [o1[0], y0, o1[1]], [o1[0], y1, o1[1]], [o0[0], y1, o0[1]], [m[0], 0, m[1]])
      b.quad([n0[0], y0, n0[1]], [n1[0], y0, n1[1]], [n1[0], y1, n1[1]], [n0[0], y1, n0[1]], [-m[0], 0, -m[1]])
      b.quad([n0[0], y1, n0[1]], [n1[0], y1, n1[1]], [o1[0], y1, o1[1]], [o0[0], y1, o0[1]], [0, 1, 0])
      b.quad([n0[0], y0, n0[1]], [n1[0], y0, n1[1]], [o1[0], y0, o1[1]], [o0[0], y0, o0[1]], [0, -1, 0])
    }
  }
  b.tag = [-1, 0, METAL, 0]
  hoop(HALO_RADIUS, 0.05, -0.055, 0.055)
  hoop(HALO_RADIUS - 0.34, 0.028, -0.016, 0.016)
  // ties between the two hoops
  for (let i = 0; i < 48; i++) {
    if (i % 6 === 0) continue
    b.matrix.makeRotationY((i / 48) * Math.PI * 2)
    b.box(0, -0.008, 0.008, HALO_RADIUS - 0.17, 0.007, 0.16, 0, true)
  }
  // the nodes: a small metal housing with a lit slot on top, in front and below
  TOOLS.forEach((_, i) => {
    b.matrix.makeRotationY((i / TOOLS.length) * Math.PI * 2)
    const shell = rect(0.34, 0.62, 0.07).map(([x, z]): [number, number] => [x, z + HALO_RADIUS - 0.08])
    b.tag = [i, 0, METAL, i]
    b.walls(shell, -0.1, 0.085)
    b.walls(shell, 0.085, 0.11, inset(shell, 0.025))
    b.lid(inset(shell, 0.025), 0.11)
    b.lid(shell, -0.1, false)
    b.tag = [i, 0, LENS, i]
    b.box(0, 0.1, 0.118, HALO_RADIUS - 0.08, 0.035, 0.2)
    b.box(0, -0.022, 0.022, HALO_RADIUS + 0.225, 0.085, 0.012, 0, true)
    b.box(0, -0.108, -0.09, HALO_RADIUS - 0.08, 0.07, 0.2, 0, true)
  })
  return b.build()
}

/** The ring of eight receivers in the mast, one per tool. */
export const ToolsHalo = memo(function ToolsHalo({ frame }: { frame: FrameRef }) {
  const parts = useMemo(() => {
    const uLit = { value: Array<number>(TOOLS.length).fill(0) }
    const uDim = { value: 1 }
    const material = new THREE.MeshStandardMaterial({
      color: color(MAT.haloRing.color), roughness: MAT.haloRing.roughness, metalness: MAT.haloRing.metalness,
    })
    const extra = { uLit, uDim, uLens: { value: glow(MAT.toolNode.emissive, MAT.toolNode.glow) } }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, extra)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aId;\nflat varying vec4 vId;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvId = aId;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          flat varying vec4 vId;
          uniform float uLit[${TOOLS.length}];
          uniform float uDim;
          uniform vec3 uLens;`)
        .replace('#include <emissivemap_fragment>', `
          if (vId.z > .5) totalEmissiveRadiance = uLens * (.02 + uLit[int(vId.x + .5)]);
          totalEmissiveRadiance *= uDim;
          diffuseColor.rgb *= uDim;`)
    }
    return { uLit, uDim, material, geometry: buildHalo() }
  }, [])
  useEffect(() => () => {
    parts.geometry.dispose()
    parts.material.dispose()
  }, [parts])

  useFrame(() => {
    const { state, open } = frame.current
    TOOLS.forEach((_, i) => { parts.uLit.value[i] = rampAt(state.toolsLit, i, TOOLS.length) })
    parts.uDim.value = 1 - 0.7 * open
  }, -1)

  return (
    <mesh
      geometry={parts.geometry}
      material={parts.material}
      position={[HALO_CENTRE[0], HALO_HEIGHT, HALO_CENTRE[1]]}
      scale={RADIUS / HALO_RADIUS}
      castShadow
      layers-mask={REFLECT_MASK}
    />
  )
})
