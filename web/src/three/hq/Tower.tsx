import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { DECKS, DECK_GAP, DEPARTMENTS, TOWER_HEIGHTS, clamp01, towerPosition, type DeptKey } from '../layout'
import { WORLDS } from '../../worlds/worlds'
import { MAT, REFLECT_MASK, STATUS, color, glow } from '../materials'
import type { FrameRef } from './frame'
import { NOISE } from './glsl'
import { towerStatus } from './state'
import { buildTowers } from './towerGeometry'

const N = DEPARTMENTS.length

type Uniforms = {
  uLift: { value: number[] }
  uFocus: { value: number }
  uActive: { value: number[] }
  uDim: { value: number[] }
  uTrim: { value: number[] }
  uPending: { value: number[] }
  uStrip: { value: THREE.Color[] }
  uHatch: { value: number[] }
  uDawn: { value: number }
  uOpen: { value: number }
  uCentre: { value: THREE.Vector2 }
}

const LIFT_PARS = /* glsl */ `
attribute vec4 aId; // tower, deck, part, seed
uniform float uLift[${DECKS}];
uniform float uFocus;
`
const LIFT = /* glsl */ `
if (abs(aId.x - uFocus) < .5) transformed.y += uLift[int(aId.y + .5)];
`

/** One material for all towers. Per-part colour, roughness and glow come from small lookup tables. */
function createTowerMaterial(uniforms: Uniforms): THREE.MeshStandardMaterial {
  const none = { color: '#000000', roughness: 1, metalness: 0 }
  const glass = { color: '#0E0E0D', roughness: 0.16, metalness: 0.55 }
  const table = [MAT.towerBody, MAT.towerFin, MAT.towerCap, glass, none, none, none, none]
  const lookup = {
    uPartColor: { value: table.map((m) => color(m.color)) },
    uPartRough: { value: table.map((m) => m.roughness) },
    uPartMetal: { value: table.map((m) => m.metalness) },
    uLight: { value: glow(MAT.floorLight.emissive, MAT.floorLight.glow) },
    uTrimColor: { value: color(MAT.trim.color) },
    uAmber: { value: color(MAT.pending.color) },
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, lookup)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${LIFT_PARS}
        attribute vec3 aUvh;
        flat varying vec4 vId;
        varying vec3 vUvh;
        varying vec3 vWorld;
        varying float vFlat;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        ${LIFT}
        vId = aId; vUvh = aUvh;
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
        vFlat = abs(normal.y) * step(abs(aId.x - uFocus), .5);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        flat varying vec4 vId;
        varying vec3 vUvh;
        varying vec3 vWorld;
        varying float vFlat;
        uniform float uOpen;
        uniform vec2 uCentre;
        uniform vec3 uPartColor[8];
        uniform float uPartRough[8];
        uniform float uPartMetal[8];
        uniform float uActive[${N}];
        uniform float uDim[${N}];
        uniform float uTrim[${N}];
        uniform float uPending[${N}];
        uniform vec3 uStrip[${N}];
        uniform float uHatch[${N}];
        uniform vec3 uLight;
        uniform vec3 uTrimColor;
        uniform vec3 uAmber;
        uniform float uDawn;
        ${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        int tower = int(vId.x + .5);
        int part = int(vId.z + .5);
        float dimmed = 1. - .72 * uDim[tower];
        // cast stone: a slightly different tone per storey, with a fine grain
        float tone = .86 + .28 * hash11(vId.w + vId.x * 13.);
        tone *= .92 + .16 * vnoise(vec2(vWorld.x + vWorld.z, vWorld.y) * 9.);
        diffuseColor.rgb = uPartColor[part] * (part == 0 || part == 2 ? tone : 1.) * dimmed;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uPartRough[part];')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uPartMetal[part];')
      .replace('#include <opaque_fragment>', `
        outgoingLight = totalDiffuse + min(totalSpecular, vec3(.16)) + totalEmissiveRadiance;
        #include <opaque_fragment>`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        // activation climbs the tower storey by storey
        float on = smoothstep(vUvh.z * .8, vUvh.z * .8 + .2, uActive[tower]);
        if (part == 3) {
          // rooms behind the glass: some lit, some not, brighter towards the ceiling
          float bay = floor(vUvh.x / .3);
          float r = hash21(vec2(bay + vId.w * 17., vId.x * 5. + vId.w));
          float room = r < .3 ? .06 : mix(.22, 1., pow((r - .3) / .7, 1.4));
          float edge = smoothstep(.0, .06, fract(vUvh.x / .3)) * smoothstep(1., .94, fract(vUvh.x / .3));
          float fall = mix(.32, 1., smoothstep(0., 1., vUvh.y));
          // at night a few people have left the light on
          float resting = r > .9 ? .3 : .012;
          totalEmissiveRadiance = uLight * vec3(1.15, .86, .56) * edge * fall * (resting + on * room * 1.5);
          totalEmissiveRadiance *= mix(1., .7, uDawn);
        } else if (part == 4) {
          totalEmissiveRadiance = uLight * (.015 + on);
        } else if (part == 5) {
          totalEmissiveRadiance = uTrimColor * uTrim[tower];
        } else if (part == 6) {
          float hatch = mix(1., step(.5, fract(vWorld.y * 14.)), uHatch[tower]);
          totalEmissiveRadiance = uStrip[tower] * hatch * (.05 + .95 * on);
        } else if (part == 7) {
          totalEmissiveRadiance = uAmber * uPending[tower];
        }
        // the opened decks are lit from within
        if (vFlat > .5 && part < 3) {
          float d = length(vWorld.xz - uCentre);
          totalEmissiveRadiance += uLight * .16 * uOpen * exp(-d * d * 2.2);
        }
        totalEmissiveRadiance *= dimmed;`)
  }
  return material
}

function createDepthMaterial(uniforms: Uniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLift: uniforms.uLift, uFocus: uniforms.uFocus })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${LIFT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIFT}`)
  }
  return material
}

type Props = {
  frame: FrameRef
  onSelect?: (key: DeptKey) => void
  onHover?: (key: DeptKey | null) => void
}

/** The nine department towers: one mesh to draw, plus nine invisible boxes to point at. */
export const Towers = memo(function Towers({ frame, onSelect, onHover }: Props) {
  const parts = useMemo(() => {
    const uniforms: Uniforms = {
      uLift: { value: Array(DECKS).fill(0) },
      uFocus: { value: -1 },
      uActive: { value: Array(N).fill(0) },
      uDim: { value: Array(N).fill(0) },
      uTrim: { value: Array(N).fill(0) },
      uPending: { value: Array(N).fill(0) },
      uStrip: { value: Array.from({ length: N }, () => new THREE.Color()) },
      uHatch: { value: Array(N).fill(0) },
      uDawn: { value: 0 },
      uOpen: { value: 0 },
      uCentre: { value: new THREE.Vector2() },
    }
    const geometry = buildTowers()
    // the opened tower grows past the resting bounds
    geometry.boundingSphere!.radius += DECKS * DECK_GAP
    return { uniforms, geometry, material: createTowerMaterial(uniforms), depth: createDepthMaterial(uniforms) }
  }, [])
  useEffect(() => () => {
    parts.geometry.dispose()
    parts.material.dispose()
    parts.depth.dispose()
  }, [parts])

  useFrame(() => {
    const f = frame.current
    const u = parts.uniforms
    const { state } = f
    u.uFocus.value = state.focus ? DEPARTMENTS.findIndex((d) => d.key === state.focus) : -1
    u.uLift.value = f.lift
    u.uDim.value = f.dim
    u.uDawn.value = state.dawn
    u.uOpen.value = f.open
    if (state.focus) {
      const [x, , z] = towerPosition(state.focus)
      u.uCentre.value.set(x, z)
    }
    const breathe = 1 + 0.13 * Math.sin((f.time * Math.PI * 2) / 2.4)
    const pulse = 0.5 + 0.5 * Math.sin((f.time * Math.PI * 2) / 1.6)
    DEPARTMENTS.forEach(({ key }, i) => {
      u.uActive.value[i] = clamp01(state.activation[key] ?? 0)
      u.uTrim.value[i] = state.focus === key ? MAT.trim.focus : f.hover === key ? MAT.trim.hover : 0
      u.uPending.value[i] = (state.pending?.[key] ?? 0) > 0
        ? MAT.pending.low + (MAT.pending.high - MAT.pending.low) * pulse
        : 0
      const status = towerStatus(state.agents?.[key])
      if (state.colours) u.uStrip.value[i].set(WORLDS[i].accent).multiplyScalar(2.3)
      else {
        u.uStrip.value[i]
          .set(STATUS[status].color)
          .multiplyScalar(STATUS[status].strip * (status === 'running' ? breathe : 1))
      }
      u.uHatch.value[i] = status === 'off' ? 1 : 0
    })
  }, -1)

  return (
    <>
      <mesh
        geometry={parts.geometry}
        material={parts.material}
        customDepthMaterial={parts.depth}
        castShadow
        receiveShadow
        raycast={() => null}
        layers-mask={REFLECT_MASK}
      />
      {(onSelect || onHover) && DEPARTMENTS.map(({ key }) => (
        <Target key={key} dept={key} frame={frame} onSelect={onSelect} onHover={onHover} />
      ))}
    </>
  )
})

const TARGET_BOX = new THREE.BoxGeometry(2.1, 1, 2.1).translate(0, 0.5, 0)
const TARGET_MATERIAL = new THREE.MeshBasicMaterial()

/** Invisible, so it costs no draw call; the raycaster still finds it. Grows with the opened tower. */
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
