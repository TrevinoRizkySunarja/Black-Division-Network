import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { clamp01 } from '../../worlds/film/curve'
import { BODY, type Layout } from '../core/layout'
import type { Play } from '../core/types'
import { down, up } from './look'

const BEVEL = 0.045
const m = new THREE.Matrix4()
const WICK = 0.022

/**
 * All candles in two draw calls. The body is dark glass with a tube of light inside: the shader looks along the bent
 * ray through the glass, so the light has depth and moves when you turn the stage. No second render of the scene needed.
 */
export class Candles {
  readonly group = new THREE.Group()
  /** place of the camera, in the space of the stage: set before every render */
  readonly eye = { value: new THREE.Vector3() }
  private bodies: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  private wicks: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>
  private half: THREE.InstancedBufferAttribute
  private lit: THREE.InstancedBufferAttribute
  private wickLit: THREE.InstancedBufferAttribute
  private play: Play
  private place: Layout

  constructor(play: Play, place: Layout, env: THREE.Texture) {
    this.play = play
    this.place = place
    const n = play.candles.length
    const box = new RoundedBoxGeometry(BODY, 1, BODY, 2, BEVEL)
    this.half = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)
    this.wickLit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)
    const tint = new Float32Array(n * 3)
    play.candles.forEach(([, o, , , c], i) => (c >= o ? up : down).toArray(tint, i * 3))
    const tints = new THREE.InstancedBufferAttribute(tint, 3)
    box.setAttribute('aHalf', this.half)
    box.setAttribute('aLit', this.lit)
    box.setAttribute('aTint', tints)

    const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0, ior: 2.1, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.5 })
    glass.onBeforeCompile = (shader) => {
      shader.uniforms.uEye = this.eye
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aHalf, aLit; attribute vec3 aTint; uniform vec3 uEye;
          varying vec3 vTint, vAt, vRay, vOut; varying float vLit, vHalf;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float round_ = ${BEVEL.toFixed(3)};
          float flat_ = min(1., aHalf / round_);
          transformed.y = sign(position.y) * ((abs(position.y) - (.5 - round_)) * flat_ + max(0., aHalf - round_));
          vTint = aTint; vLit = aLit; vHalf = aHalf; vAt = transformed; vOut = normal;
          vRay = transformed + instanceMatrix[3].xyz - uEye;`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vTint, vAt, vRay, vOut; varying float vLit, vHalf;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = vTint * vTint * mix(.05, .22, min(vLit, 1.));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 ray = normalize(vRay); vec3 out_ = normalize(vOut);
          vec3 bent = refract(ray, out_, .72);
          float flatRay = max(dot(bent.xz, bent.xz), 1e-3);
          float reach = max(0., -dot(vAt.xz, bent.xz) / flatRay);
          vec3 deep = vAt + bent * reach;
          float off = length(deep.xz);
          float ends = smoothstep(vHalf, vHalf - min(.12, vHalf * .5), abs(deep.y));
          float tube = ends * (.0011 / (off * off + .0012) + .2 * exp(-off * 16.));
          float edge = pow(1. - abs(dot(ray, out_)), 3.);
          float rim = smoothstep(.6, .95, max(abs(vAt.x), abs(vAt.z)) / ${(BODY / 2).toFixed(3)}) * smoothstep(.5, .95, abs(vAt.y) / max(vHalf, .001));
          // every face catches its own share of the light, and it comes in from above
          float side_ = abs(out_.z) + abs(out_.x) * .38 + max(out_.y, 0.) * 1.5;
          float sink = smoothstep(-1., 1., vAt.y / max(vHalf, .001));
          // two long lamps close by: their reflections slide over the glass when you turn the stage
          vec3 back = vAt + reflect(ray, out_) * .34;
          float s1 = dot(back.xy, vec2(.62, .78)) - .16; float s2 = dot(back.xy, vec2(.62, .78)) + .2;
          float lamps = exp(-s1 * s1 * 420.) + .45 * exp(-s2 * s2 * 2600.);
          float on_ = min(vLit, 1.3);
          totalEmissiveRadiance += vTint * vLit * (tube * .62 + edge * .5 + (.035 + .15 * sink * sink) * side_)
            + mix(vTint, vec3(1.), .5) * on_ * (lamps * .42 * (.35 + .65 * abs(out_.z)) + rim * .3);`)
    }
    this.bodies = new THREE.InstancedMesh(box, glass, n)
    this.bodies.frustumCulled = false

    const stick = new THREE.CylinderGeometry(WICK, WICK, 1, 8, 1)
    stick.setAttribute('aLit', this.wickLit)
    stick.setAttribute('aTint', tints)
    const steel = new THREE.MeshStandardMaterial({ color: '#8d928e', roughness: 0.28, metalness: 0.9, envMap: env, envMapIntensity: 1.1 })
    steel.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; attribute vec3 aTint; varying vec3 vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aTint * aLit;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * .34;')
    }
    this.wicks = new THREE.InstancedMesh(stick, steel, n)
    this.wicks.frustumCulled = false
    this.group.add(this.bodies, this.wicks)
  }

  /** `shown` may be broken: the last candle is then still growing. `light(i)` is how bright each one is. */
  update(shown: number, light: (i: number) => number) {
    const { play, place } = this
    for (let i = 0; i < play.candles.length; i++) {
      const [, o, h, l, c] = play.candles[i]
      const born = clamp01((shown - i) / 1.6)
      // a candle grows out of its open, a little too far, and settles
      const grow = born <= 0 ? 0 : 1 - (1 - born) ** 3 * Math.cos(born * 5)
      const open = place.y(o)
      const close = place.y(c)
      const now = open + (close - open) * grow
      this.half.setX(i, born <= 0 ? 0 : Math.max(0.022, Math.abs(now - open) / 2))
      this.bodies.setMatrixAt(i, m.makeTranslation(place.x(i), born <= 0 ? -999 : (now + open) / 2, 0))
      const top = open + (place.y(h) - open) * grow
      const bottom = open + (place.y(l) - open) * grow
      m.makeScale(1, Math.max(0.001, top - bottom), 1).setPosition(place.x(i), born <= 0 ? -999 : (top + bottom) / 2, 0)
      this.wicks.setMatrixAt(i, m)
      const glow = light(i) + (1 - born) * 2.2
      this.lit.setX(i, glow)
      this.wickLit.setX(i, glow)
    }
    for (const a of [this.half, this.lit, this.wickLit, this.bodies.instanceMatrix, this.wicks.instanceMatrix]) a.needsUpdate = true
  }

  dispose() {
    for (const x of [this.bodies, this.wicks]) { x.geometry.dispose(); x.material.dispose(); x.dispose() }
  }
}
