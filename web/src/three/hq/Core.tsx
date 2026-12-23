import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CORE_HEIGHT, ramp } from '../layout'
import { LIGHT, MAT, REFLECT_MASK, color } from '../materials'
import { Builder, inset, rect, type Outline } from './builder'
import type { FrameRef } from './frame'
import { NOISE } from './glsl'

const SLIT = 0.085
const BASE = 0.86
const TOP = 0.6

/** Half width of the monolith at height y; it tapers. */
const half = (y: number) => BASE + (TOP - BASE) * (y / CORE_HEIGHT)

/** Four corner plates of dark metal in tall courses. The gaps between them show the light inside. */
function buildShell(): THREE.BufferGeometry {
  const b = new Builder()
  const courses = [0.18, 0.98, 1.9, 2.92, 3.9, 4.75, 5.45, 6.0, CORE_HEIGHT]
  const seam = 0.022
  const corner = (y: number, sx: number, sz: number): Outline => {
    const h = half(y)
    const c = 0.2
    const [x0, x1] = sx > 0 ? [SLIT, h] : [-h, -SLIT]
    const [z0, z1] = sz > 0 ? [SLIT, h] : [-h, -SLIT]
    // a square with the outer corner cut
    const o: Outline = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
    const k = sx > 0 ? (sz > 0 ? 2 : 1) : (sz > 0 ? 3 : 0)
    const p = o[k]
    const prev = o[(k + 3) % 4]
    const next = o[(k + 1) % 4]
    const to = (q: [number, number]): [number, number] => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      return [p[0] + ((q[0] - p[0]) / l) * c, p[1] + ((q[1] - p[1]) / l) * c]
    }
    return [...o.slice(0, k), to(prev), to(next), ...o.slice(k + 1)]
  }
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      for (let i = 0; i < courses.length - 1; i++) {
        const y0 = courses[i]
        const y1 = courses[i + 1] - seam
        const lo = corner(y0, sx, sz)
        const hi = corner(y1, sx, sz)
        const rim = inset(hi, 0.014)
        b.tag = [0, 0, 0, i]
        b.level = y0 / CORE_HEIGHT
        b.walls(lo, y0, y1 - 0.014, hi)
        b.walls(hi, y1 - 0.014, y1, rim)
        b.lid(rim, y1)
        b.lid(lo, y0, false)
      }
    }
  }
  // stepped base
  b.plate(rect(2.5, 2.5, 0.42), 0, 0.07, 0.02, false)
  b.plate(rect(2.1, 2.1, 0.34), 0.07, 0.16, 0.02, false)
  return b.build()
}

/** The headquarters core: a dark monolith around a column of light. */
export const Core = memo(function Core({ frame }: { frame: FrameRef }) {
  const parts = useMemo(() => {
    const uFlow = { value: 0 }
    const uTime = { value: 0 }
    const uDim = { value: 1 }
    const shell = new THREE.MeshStandardMaterial({
      color: color(MAT.coreShell.color),
      roughness: MAT.coreShell.roughness,
      metalness: MAT.coreShell.metalness,
    })
    // the core light sits inside the shell, centimetres from the metal: cap what that does to the plates
    shell.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(.2));\n#include <opaque_fragment>',
      )
    }
    const column = new THREE.ShaderMaterial({
      uniforms: {
        uFlow, uTime, uDim,
        uBase: { value: color(MAT.coreColumn.color) },
        uLight: { value: color(MAT.coreColumn.emissive) },
        uGlow: { value: MAT.coreColumn.glow },
      },
      vertexShader: /* glsl */ `
        varying vec3 vP;
        void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP;
        uniform float uFlow, uTime, uDim, uGlow;
        uniform vec3 uBase, uLight;
        ${NOISE}
        void main() {
          float y = vP.y / ${CORE_HEIGHT.toFixed(2)};
          // light enters at the top, where the conduits arrive, and runs down
          float lit = smoothstep(1. - uFlow * 1.25, 1.25 - uFlow * 1.25, y);
          // a bright thread in the slit, softer towards the plates
          float across = min(abs(vP.x), abs(vP.z));
          float thread = mix(.3, 1., smoothstep(.075, .0, across));
          float stir = .86 + .2 * vnoise(vec2(vP.x * 7. + vP.z * 7., vP.y * 1.6 + uTime * .5));
          vec3 c = uBase * .35 + uLight * uGlow * lit * stir * thread * (.35 + .65 * uFlow);
          gl_FragColor = vec4(c * uDim, 1.);
        }`,
    })
    return {
      uFlow, uTime, uDim, shell, column,
      shellGeometry: buildShell(),
      columnGeometry: new THREE.BoxGeometry(0.44, CORE_HEIGHT - 0.16, 0.44).translate(0, CORE_HEIGHT / 2 + 0.02, 0),
      light: new THREE.PointLight(LIGHT.core.color, 0, LIGHT.core.distance, LIGHT.core.decay),
    }
  }, [])
  useEffect(() => () => {
    parts.shell.dispose()
    parts.column.dispose()
    parts.shellGeometry.dispose()
    parts.columnGeometry.dispose()
    parts.light.dispose()
  }, [parts])

  useFrame(() => {
    const f = frame.current
    const lit = ramp(0.45, 1, f.state.coreFlow)
    parts.uFlow.value = lit
    parts.uTime.value = f.time
    parts.uDim.value = 1 - 0.55 * f.open
    parts.light.intensity = LIGHT.core.power * lit * (1 - 0.4 * f.open)
  }, -1)

  return (
    <>
      <mesh geometry={parts.shellGeometry} material={parts.shell} castShadow receiveShadow layers-mask={REFLECT_MASK} />
      <mesh geometry={parts.columnGeometry} material={parts.column} layers-mask={REFLECT_MASK} />
      <primitive object={parts.light} position={[0, 3.4, 0]} layers-mask={REFLECT_MASK} />
    </>
  )
})
