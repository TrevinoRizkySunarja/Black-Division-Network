import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HALO_CENTRE, HALO_HEIGHT, HALO_RADIUS, TOOLS, ramp } from '../layout'
import { MAT, REFLECT_MASK, color } from '../materials'
import { Builder } from './builder'
import { CONDUITS, sweep } from './conduitPaths'
import type { FrameRef } from './frame'
import { PACKET } from './glsl'
import { rampAt } from './state'

const PER_CONDUIT = 5
const COUNT = CONDUITS.length * PER_CONDUIT

function build(radius: number, sides: number, raise: number) {
  const b = new Builder()
  CONDUITS.forEach((curve, i) => {
    b.tag = [i, 0, 0, i]
    sweep(b, curve, radius, sides, 36, raise)
  })
  return b.build()
}

/** Cables from the tools in the mast to the command post, with the data that runs through them. */
export const Conduits = memo(function Conduits({ frame }: { frame: FrameRef }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const height = useThree((s) => s.size.height)
  const parts = useMemo(() => {
    const uniforms = {
      uFlow: { value: 0 },
      uTime: { value: 0 },
      uDim: { value: 1 },
      uLit: { value: Array<number>(TOOLS.length).fill(0) },
      uColor: { value: color(MAT.conduitLine.color) },
    }
    const line = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aId;
        attribute vec3 aUvh;
        varying float vT;
        flat varying int vI;
        void main() { vT = aUvh.y; vI = int(aId.x + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        varying float vT;
        flat varying int vI;
        uniform float uFlow, uTime, uDim;
        uniform float uLit[${TOOLS.length}];
        uniform vec3 uColor;
        ${PACKET}
        void main() {
          // the front runs from the tool down to the core during the first half of coreFlow
          float front = smoothstep(vT, vT + .1, uFlow * 2.2 - float(vI) * .02);
          float run = packet(vT, uTime * .3 + float(vI) * .29 + uFlow * 1.5, .16);
          float power = ${MAT.conduitLine.idle} * (.25 + .75 * uLit[vI]);
          power = mix(power, .55 + ${(MAT.conduitLine.flow - 0.55).toFixed(2)} * run, front);
          gl_FragColor = vec4(uColor * power * uDim, 1.);
        }`,
    })
    const tube = new THREE.MeshStandardMaterial({
      color: color(MAT.haloRing.color), roughness: MAT.haloRing.roughness, metalness: MAT.haloRing.metalness,
    })
    const particles = new THREE.BufferGeometry()
    particles.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage))
    particles.setAttribute('aPower', new THREE.BufferAttribute(new Float32Array(COUNT), 1).setUsage(THREE.DynamicDrawUsage))
    particles.boundingSphere = new THREE.Sphere(new THREE.Vector3(HALO_CENTRE[0], HALO_HEIGHT - 1, HALO_CENTRE[1]), HALO_RADIUS + 2)
    const dots = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 }, uColor: { value: color(MAT.particle.color).multiplyScalar(MAT.particle.glow) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aPower;
        uniform float uScale;
        varying float vPower;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv;
          float size = uScale * .026 / -mv.z;
          gl_PointSize = max(size, 1.2);
          vPower = aPower * min(1., size / 1.2);
        }`,
      fragmentShader: /* glsl */ `
        varying float vPower;
        uniform vec3 uColor;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(uColor, ${MAT.particle.opacity} * vPower * smoothstep(1., .1, d));
        }`,
    })
    return {
      uniforms, line, tube, particles, dots,
      tubes: build(0.014, 6, 0),
      lines: build(0.005, 4, 0.017),
      paths: CONDUITS.map((c) => c.getPoints(80)),
    }
  }, [])
  useEffect(() => () => {
    for (const p of [parts.line, parts.tube, parts.particles, parts.dots, parts.tubes, parts.lines]) p.dispose()
  }, [parts])

  useFrame(({ camera }) => {
    const { state, open, time } = frame.current
    const u = parts.uniforms
    u.uFlow.value = state.coreFlow
    u.uTime.value = time
    u.uDim.value = 1 - 0.75 * open
    TOOLS.forEach((_, i) => { u.uLit.value[i] = rampAt(state.toolsLit, i, TOOLS.length) })

    const position = parts.particles.attributes.position as THREE.BufferAttribute
    const power = parts.particles.attributes.aPower as THREE.BufferAttribute
    const amount = ramp(0.05, 0.45, state.coreFlow) * (1 - open)
    parts.paths.forEach((points, c) => {
      for (let k = 0; k < PER_CONDUIT; k++) {
        const i = c * PER_CONDUIT + k
        const seed = (i * 0.618) % 1
        // scrolling moves the data as well as the clock, so scrubbing back sends it back
        const t = (k / PER_CONDUIT + seed * 0.08 + time * (0.1 + seed * 0.05) + state.coreFlow * 1.2) % 1
        const at = Math.min(79.999, t * 80)
        const p = points[Math.floor(at)]
        const q = points[Math.floor(at) + 1]
        const f = at % 1
        const drift = 0.02 * Math.sin(i * 2.4 + t * 9)
        position.setXYZ(
          i,
          p.x + (q.x - p.x) * f + drift * Math.cos(i * 1.7),
          p.y + (q.y - p.y) * f + drift * 0.8,
          p.z + (q.z - p.z) * f + drift * Math.sin(i * 1.7),
        )
        power.setX(i, amount * ramp(0, 0.08, t) * ramp(1, 0.94, t) * (0.5 + 0.5 * seed))
      }
    })
    position.needsUpdate = true
    power.needsUpdate = true
    parts.dots.uniforms.uScale.value = (height * dpr) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  }, -1)

  return (
    <>
      <mesh geometry={parts.tubes} material={parts.tube} castShadow layers-mask={REFLECT_MASK} />
      <mesh geometry={parts.lines} material={parts.line} layers-mask={REFLECT_MASK} />
      <points geometry={parts.particles} material={parts.dots} />
    </>
  )
})
