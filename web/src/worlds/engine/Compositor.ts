import * as THREE from 'three'
import type { Tier } from '../film/quality'
import type { TransitionKind } from '../film/timeline'
import { DOWN, FINAL, FULLSCREEN, KIND, MIX, UP } from './shaders'

export type Look = { accent: THREE.Color; light: THREE.Color; deep: THREE.Color }
export type MixInput = { kind: TransitionKind; axis: 'x' | 'y'; t: number; centre: THREE.Vector2; from: Look; to: Look }

const pass = (fragmentShader: string, uniforms: Record<string, unknown>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), ...extra,
  })

/** Owns the buffers. Scenes go into `a` and `b`; `present` mixes them, adds bloom and puts the picture on screen. */
export class Compositor {
  a!: THREE.WebGLRenderTarget
  b!: THREE.WebGLRenderTarget
  mask!: THREE.WebGLRenderTarget
  /** the mixed picture of a transition; the flying points are drawn on top of it */
  mixed!: THREE.WebGLRenderTarget
  private chain: THREE.WebGLRenderTarget[] = []
  private quad: THREE.Mesh
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private mix = pass(MIX, {
    tA: null, tB: null, tMask: null, uKind: 0, uT: 0, uAspect: 1, uTime: 0, uAxis: 1, uCentre: new THREE.Vector2(0.5, 0.5),
    uAccentA: new THREE.Color(), uAccentB: new THREE.Color(), uLightA: new THREE.Color(), uDeepB: new THREE.Color(),
  })
  private down = pass(DOWN, { tSrc: null, uTexel: new THREE.Vector2(), uFirst: 0 })
  private up = pass(UP, { tSrc: null, uTexel: new THREE.Vector2(), uPower: 1 }, { blending: THREE.AdditiveBlending, transparent: true })
  private final = pass(FINAL, { tSrc: null, tBloom: null, uBloom: 0.6, uExposure: 1, uSpeed: 0, uTime: 0, uAspect: 1, uFade: 1 })
  private key = ''
  private gl: THREE.WebGLRenderer

  constructor(gl: THREE.WebGLRenderer) {
    this.gl = gl
    const triangle = new THREE.BufferGeometry()
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.quad = new THREE.Mesh(triangle)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  /** Buffers follow the drawing size and the tier; nothing happens while both stay the same. */
  fit(width: number, height: number, tier: Tier) {
    const key = `${width}x${height}|${tier.samples}|${tier.bloom}`
    if (key === this.key) return
    this.key = key
    this.freeTargets()
    const hdr = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }
    this.a = new THREE.WebGLRenderTarget(width, height, { ...hdr, samples: tier.samples })
    this.b = new THREE.WebGLRenderTarget(width, height, { ...hdr, samples: tier.samples })
    this.mixed = new THREE.WebGLRenderTarget(width, height, { ...hdr, depthBuffer: false })
    this.mask = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, samples: tier.samples })
    let w = width
    let h = height
    for (let i = 0; i < tier.bloom; i++) {
      w = Math.max(2, w >> 1)
      h = Math.max(2, h >> 1)
      this.chain.push(new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: false }))
    }
  }

  private draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material
    this.gl.setRenderTarget(target)
    this.gl.render(this.scene, this.camera)
  }

  /** Compile everything while the first scene stands still, so no transition stutters the first time. */
  warm() {
    for (const m of [this.mix, this.down, this.up, this.final]) {
      // a shader belongs to the kind of buffer it writes to
      this.gl.setRenderTarget(m === this.final ? null : this.mixed)
      this.quad.material = m
      void this.gl.compileAsync(this.scene, this.camera)
    }
    this.gl.setRenderTarget(null)
  }

  blend(input: MixInput, time: number) {
    const u = this.mix.uniforms
    u.tA.value = this.a.texture
    u.tB.value = this.b.texture
    u.tMask.value = this.mask.texture
    u.uKind.value = KIND[input.kind]
    u.uAxis.value = input.axis === 'y' ? 1 : 0
    u.uT.value = input.t
    u.uTime.value = time
    u.uAspect.value = this.a.width / this.a.height
    u.uCentre.value.copy(input.centre)
    u.uAccentA.value.copy(input.from.accent)
    u.uLightA.value.copy(input.from.light)
    u.uAccentB.value.copy(input.to.accent)
    u.uDeepB.value.copy(input.to.deep)
    this.draw(this.mix, this.mixed)
  }

  present(source: THREE.WebGLRenderTarget, options: { time: number; speed: number; exposure: number; bloom: number; fade: number }) {
    const { gl } = this
    gl.autoClear = true
    let from = source
    this.chain.forEach((target, i) => {
      this.down.uniforms.tSrc.value = from.texture
      this.down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0
      this.draw(this.down, target)
      from = target
    })
    gl.autoClear = false
    for (let i = this.chain.length - 1; i > 0; i--) {
      const src = this.chain[i]
      this.up.uniforms.tSrc.value = src.texture
      this.up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height)
      this.up.uniforms.uPower.value = 0.82
      this.draw(this.up, this.chain[i - 1])
    }
    gl.autoClear = true
    const u = this.final.uniforms
    u.tSrc.value = source.texture
    u.tBloom.value = this.chain[0].texture
    u.uBloom.value = options.bloom
    u.uExposure.value = options.exposure
    u.uSpeed.value = options.speed
    u.uTime.value = options.time
    u.uAspect.value = source.width / source.height
    u.uFade.value = options.fade
    this.draw(this.final, null)
  }

  private freeTargets() {
    for (const t of [this.a, this.b, this.mask, this.mixed, ...this.chain]) t?.dispose()
    this.chain = []
  }

  dispose() {
    this.freeTargets()
    this.quad.geometry.dispose()
    for (const m of [this.mix, this.down, this.up, this.final]) m.dispose()
  }
}
