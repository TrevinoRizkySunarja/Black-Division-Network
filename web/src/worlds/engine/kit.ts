import * as THREE from 'three'
import type { Look } from './Compositor'
import { NOISE } from './shaders'

export type MaterialName = 'body' | 'accent' | 'light' | 'glass'
export type BodyStyle = { color: string; roughness: number; metalness: number; clearcoat?: number }
/** The four materials every hero object is made of, in the colours of its world. */
export type Parts = Record<MaterialName, THREE.MeshPhysicalMaterial>
export type Kit = Parts & {
  look: Look
  /** the same four for instanced parts: a material that serves both kinds is looked up again on every draw */
  loose: Parts
  /** strength of the glowing parts, and how awake the object is: 0 is a dark shape, 1 has all its colour */
  shine: (power: number, wake?: number) => void
  /** 0..1: the object falls apart (particle transition) */
  dissolve: { value: number }
  refract: (on: boolean) => void
  dispose: () => void
}

export function createKit(look: Look, body: BodyStyle, lamp = 1, tint = 1, paper = 0.75): Kit {
  const dissolve = { value: 0 }
  const edge = { value: look.light.clone().lerp(look.accent, 0.4).multiplyScalar(3) }
  const patch = (m: THREE.MeshPhysicalMaterial) => {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDissolve = dissolve
      shader.uniforms.uEdge = edge
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSolid;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSolid = (modelMatrix * vec4(transformed, 1.)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vSolid; uniform float uDissolve; uniform vec3 uEdge;\n${NOISE}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uDissolve > 0.) {
            float left = vn3(vSolid * 7.) * .7 + vn3(vSolid * 23.) * .3 - uDissolve * 1.1 + .05;
            if (left < 0.) discard;
            totalEmissiveRadiance += uEdge * smoothstep(.09, 0., left);
          }`)
    }
    return m
  }
  const make = (): Parts => ({
    body: patch(new THREE.MeshPhysicalMaterial({
      color: body.color, roughness: body.roughness, metalness: body.metalness, clearcoat: body.clearcoat ?? 0.5, clearcoatRoughness: 0.28,
    })),
    accent: patch(new THREE.MeshPhysicalMaterial({
      color: look.accent.clone().multiplyScalar(tint), roughness: 0.34, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2,
      emissive: look.accent, emissiveIntensity: 0.16 * tint,
    })),
    light: patch(new THREE.MeshPhysicalMaterial({
      color: lamp < 1 ? look.light.clone().multiplyScalar(paper) : '#000000', roughness: 0.8,
      emissive: look.light.clone().lerp(look.accent, 0.35), emissiveIntensity: 2.6,
    })),
    glass: patch(new THREE.MeshPhysicalMaterial({
      color: look.light.clone().lerp(new THREE.Color('#ffffff'), 0.5), roughness: 0.07, metalness: 0,
      ior: 1.36, thickness: 0.7, attenuationColor: look.accent, attenuationDistance: 1.5, envMapIntensity: 2.1,
      emissive: look.accent, emissiveIntensity: 0.035,
      specularIntensity: 1, side: THREE.FrontSide,
    })),
  })
  const clear = look.light.clone().lerp(new THREE.Color('#ffffff'), 0.5)
  const smoke = look.accent.clone().multiplyScalar(0.05)
  const parts = make()
  const loose = make()
  // loose parts stay in the shade of the object
  loose.accent.color.multiplyScalar(0.5)
  loose.accent.emissiveIntensity = 0.05
  return {
    ...parts, look, dissolve, loose,
    shine(power, wake = 1) {
      parts.light.emissiveIntensity = loose.light.emissiveIntensity = power
      parts.accent.emissiveIntensity = 0.12 * tint * wake
      loose.accent.emissiveIntensity = 0.04 * wake
      parts.glass.emissiveIntensity = loose.glass.emissiveIntensity = 0.03 * wake
    },
    refract(on) {
      for (const { glass } of [parts, loose]) {
        glass.transmission = on ? 1 : 0
        glass.transparent = !on
        glass.opacity = on ? 1 : 0.3
        glass.depthWrite = on
        // without refraction: dark, clear glass that keeps its reflections at full strength
        glass.color.copy(on ? clear : smoke)
        glass.blending = on ? THREE.NormalBlending : THREE.CustomBlending
        glass.blendSrc = on ? THREE.SrcAlphaFactor : THREE.OneFactor
        glass.needsUpdate = true
      }
    },
    dispose() { for (const m of [...Object.values(parts), ...Object.values(loose)]) m.dispose() },
  }
}

/** Repeatable random numbers 0..1, so a world looks the same on every visit. */
export function random(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
