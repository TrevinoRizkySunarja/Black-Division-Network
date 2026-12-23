import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { DEPARTMENTS, clamp01, towerPosition } from '../layout'
import { MAT, color, glow } from '../materials'
import { Builder, inset, ngon } from './builder'
import type { FrameRef } from './frame'
import { LINE, NOISE, PACKET } from './glsl'
import { textTexture, whenFontsReady } from './text'
import { useReflection } from './useReflection'

const N = DEPARTMENTS.length
/** Distance from the centre to the flat sides of the octagon. */
const APOTHEM = 9.1
const octagon = (apothem: number) => ngon(8, apothem / Math.cos(Math.PI / 8), Math.PI / 8)

function buildSteps() {
  const b = new Builder()
  const o = octagon(APOTHEM)
  b.walls(o, -0.2, -0.03)
  b.walls(o, -0.03, 0, inset(o, 0.03))
  b.lid(o, -0.2, false)
  b.plate(octagon(APOTHEM + 0.95), -0.46, -0.25, 0.03, false)
  b.plate(octagon(APOTHEM + 2.1), -0.74, -0.51, 0.03, false)
  return b.build()
}

function buildReveals() {
  const b = new Builder()
  b.walls(octagon(APOTHEM - 0.12), -0.25, -0.2)
  b.walls(octagon(APOTHEM + 0.83), -0.51, -0.46)
  return b.build()
}

function buildTop() {
  const b = new Builder()
  b.lid(inset(octagon(APOTHEM), 0.03), 0)
  return b.build()
}

/** The wet floor must not turn a light source into a white patch: keep its highlights below the buildings. */
const CALM = /* glsl */ `
outgoingLight = totalDiffuse + min(totalSpecular, vec3(.03) + totalDiffuse * .8) + totalEmissiveRadiance;
#include <opaque_fragment>`

type FloorUniforms = {
  uActive: { value: number[] }
  uPulse: { value: number }
  uFlow: { value: number }
  uTime: { value: number }
  uDim: { value: number }
}

function createFloorMaterial(uniforms: FloorUniforms, texture: THREE.Texture, matrix: THREE.Matrix4) {
  const material = new THREE.MeshStandardMaterial({
    color: color(MAT.slab.color), roughness: MAT.slab.roughness, metalness: MAT.slab.metalness,
  })
  const extra = {
    uMirror: { value: texture },
    uMirrorMatrix: { value: matrix },
    uTowers: { value: DEPARTMENTS.map(({ key }) => { const [x, , z] = towerPosition(key); return new THREE.Vector2(x, z) }) },
    uGroove: { value: color(MAT.engraving.color) },
    uEngrave: { value: glow(MAT.engraving.emissive, MAT.engraving.glow) },
    uData: { value: color(MAT.conduitLine.color) },
    uWarm: { value: color(MAT.floorLight.emissive) },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, extra)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform mat4 uMirrorMatrix;
        varying vec3 vWorld;
        varying vec4 vMirror;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
        vMirror = uMirrorMatrix * vec4(vWorld, 1.);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vWorld;
        varying vec4 vMirror;
        uniform sampler2D uMirror;
        uniform vec2 uTowers[${N}];
        uniform float uActive[${N}];
        uniform float uPulse, uFlow, uTime, uDim;
        uniform vec3 uGroove, uEngrave, uData, uWarm;
        ${NOISE}${LINE}${PACKET}
        vec3 mirror(vec2 uv, float lod) { return textureLod(uMirror, clamp(uv, .002, .998), lod).rgb; }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 p = vWorld.xz;
        // paving that follows the octagon: a = distance out, t = distance along the side
        float sector = floor(atan(p.x, p.y) / ${(Math.PI / 4).toFixed(6)} + .5) * ${(Math.PI / 4).toFixed(6)};
        vec2 outw = vec2(sin(sector), cos(sector));
        float a = dot(p, outw);
        float t = dot(p, vec2(outw.y, -outw.x));
        float row = floor(a / .78);
        float joint = max(
          line((fract(a / .78 + .5) - .5) * .78, .006),
          line((fract(t / 1.56 + .5 * mod(row, 2.) + .5) - .5) * 1.56, .006) * step(1.6, a));
        joint = max(joint, line(abs(t) - a * tan(${(Math.PI / 8).toFixed(6)}), .008) * step(1.6, a));

        // shade at the foot of every building, and the light that spills from it
        float shade = 1.;
        vec3 spill = vec3(0.);
        float lineGlow = 0.;
        float channel = 0.;
        for (int i = 0; i < ${N}; i++) {
          float d = distance(p, uTowers[i]);
          shade *= mix(.38, 1., smoothstep(.75, 2.1, d));
          spill += uWarm * uActive[i] * .03 * exp(-max(d - .8, 0.) * 1.7);
          // the conduit in the floor, from the core to this tower
          vec2 dir = uTowers[i] / ${'6.0'};
          float along = dot(p, dir);
          float across = p.x * dir.y - p.y * dir.x;
          float s = (along - 1.25) / 3.85;
          float inside = step(0., s) * step(s, 1.);
          channel = max(channel, inside * smoothstep(.075, .06, abs(across)));
          float front = smoothstep(s, s + .08, uActive[i] * 1.08);
          float pulsing = step(abs(uPulse - float(i)), .5);
          float run = packet(s, uTime * .32 + float(i) * .37, .12);
          float burst = packet(s, uTime * .8, .22);
          float power = ${MAT.conduitLine.idle} * .5 + front * (.55 + ${MAT.conduitLine.flow} * run);
          power = mix(power, .7 + ${MAT.conduitLine.pulse} * burst, pulsing);
          lineGlow += inside * line(across, .011) * power;
        }
        shade *= mix(.45, 1., smoothstep(1., 2.4, length(p)));

        // the knowledge base: rows of etched records near the rim
        float band = step(8.32, a) * step(a, 8.72);
        vec2 cell = vec2((t + 40.) / .075, (a - 8.32) / .08);
        float record = floor(cell.y);
        float words = step(.42, vnoise(vec2(floor(cell.x) * .55, record * 9.7 + sector * 31.)));
        float etched = band * words * smoothstep(.26, .16, abs(fract(cell.y) - .5)) * step(.18, fract(cell.x));
        etched *= smoothstep(.1, .025, fwidth(a)) ;

        float stone = (.8 + .4 * fbm(p * 1.7)) * mix(1.05, .6, smoothstep(.34, .66, fbm(p * .42 + 3.)));
        diffuseColor.rgb *= stone * (.9 + .2 * hash21(vec2(row, floor(t / 1.56 + .5 * mod(row, 2.) + .5) + sector * 7.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uGroove * .3, joint * .85);
        diffuseColor.rgb = mix(diffuseColor.rgb, uGroove, etched * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, uGroove * .35, channel);
        diffuseColor.rgb *= shade * uDim;
        float wet = smoothstep(.34, .66, fbm(p * .42 + 3.));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, wet * .8);')
      .replace('#include <opaque_fragment>', CALM)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance = uEngrave * etched * (.08 + .26 * uFlow) + uEngrave * joint * .18 + spill;
        totalEmissiveRadiance += uData * lineGlow;
        totalEmissiveRadiance *= uDim;
        // rain on stone: the mirror image, blurred, broken up by the paving and strongest at a low angle
        vec2 muv = vMirror.xy / vMirror.w;
        vec2 wobble = (vec2(vnoise(p * 3.), vnoise(p * 3. + 40.)) - .5) * vec2(.0022, .012);
        muv += wobble;
        float blur = mix(3.2, 1.2, wet);
        vec3 image = mirror(muv, blur) * .4
          + (mirror(muv + vec2(0., .011) * blur, blur) + mirror(muv - vec2(0., .011) * blur, blur)) * .2
          + (mirror(muv + vec2(0., .024) * blur, blur + .6) + mirror(muv - vec2(0., .024) * blur, blur + .6)) * .1;
        float facing = saturate(normalize(cameraPosition - vWorld).y);
        float sheen = mix(.2, .78, pow(1. - facing, 2.2)) * mix(.4, 1., wet) * (1. - joint * .7) * (1. - channel * .8);
        totalEmissiveRadiance += min(image, vec3(3.)) * sheen;`)
  }
  return material
}

function calm(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', CALM)
  }
  return material
}

/** The slab everything stands on: the knowledge base, engraved and wet with rain. */
export const Foundation = memo(function Foundation({ frame }: { frame: FrameRef }) {
  const { texture, matrix } = useReflection()
  const parts = useMemo(() => {
    const uniforms: FloorUniforms = {
      uActive: { value: Array(N).fill(0) },
      uPulse: { value: -1 },
      uFlow: { value: 0 },
      uTime: { value: 0 },
      uDim: { value: 1 },
    }
    const word = textTexture()
    const name = new THREE.BufferGeometry()
    const quads = new Builder()
    for (let side = 0; side < 4; side++) {
      quads.matrix.makeRotationY((side * Math.PI) / 2)
      const w = 2.1
      const h = (w * word.height) / word.width
      const z = 7.92
      quads.quad([-w, 0.006, z + h], [w, 0.006, z + h], [w, 0.006, z - h], [-w, 0.006, z - h], [0, 1, 0])
    }
    name.copy(quads.build())
    name.setAttribute('uv', new THREE.Float32BufferAttribute(
      Array.from({ length: 16 }, (_, i) => [[0, 0], [1, 0], [1, 1], [0, 1]][i % 4]).flat(), 2,
    ))
    return {
      uniforms, word, name,
      nameMaterial: new THREE.MeshBasicMaterial({
        map: word.texture, transparent: true, depthWrite: false,
        color: glow(MAT.kennisbank.emissive, MAT.kennisbank.glow),
      }),
      top: buildTop(),
      floor: createFloorMaterial(uniforms, texture, matrix),
      steps: buildSteps(),
      edge: calm(new THREE.MeshStandardMaterial({
        color: color(MAT.slabEdge.color), roughness: MAT.slabEdge.roughness, metalness: MAT.slabEdge.metalness,
      })),
      reveals: buildReveals(),
      reveal: new THREE.MeshBasicMaterial(),
    }
  }, [texture, matrix])
  useEffect(() => {
    const redraw = () => parts.word.draw('KENNISBANK')
    redraw()
    return whenFontsReady(redraw)
  }, [parts])
  useEffect(() => () => {
    for (const item of Object.values(parts)) if ('dispose' in item && typeof item.dispose === 'function') item.dispose()
    parts.word.texture.dispose()
  }, [parts])

  useFrame(() => {
    const f = frame.current
    const u = parts.uniforms
    DEPARTMENTS.forEach(({ key }, i) => { u.uActive.value[i] = clamp01(f.state.activation[key] ?? 0) })
    u.uPulse.value = f.state.pulse ? DEPARTMENTS.findIndex((d) => d.key === f.state.pulse) : -1
    u.uFlow.value = f.state.coreFlow
    u.uTime.value = f.time
    u.uDim.value = 1 - 0.4 * f.open
    parts.reveal.color.set(MAT.floorLight.emissive).multiplyScalar((0.1 + 0.3 * f.state.coreFlow) * (1 - 0.6 * f.open))
    parts.nameMaterial.opacity = 1 - 0.6 * f.open
  }, -1)

  return (
    <>
      <mesh geometry={parts.top} material={parts.floor} receiveShadow />
      <mesh geometry={parts.name} material={parts.nameMaterial} />
      <mesh geometry={parts.steps} material={parts.edge} receiveShadow />
      <mesh geometry={parts.reveals} material={parts.reveal} />
    </>
  )
})
