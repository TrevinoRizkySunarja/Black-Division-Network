import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { random } from './kit'
import type { WorldScene } from './WorldScene'

const COUNT = 7000

/** Points on the surface of an object, in the space of its pivot. */
function sample(world: WorldScene, seed: number): Float32Array {
  const out = new Float32Array(COUNT * 3)
  const meshes: { mesh: THREE.Mesh; size: number }[] = []
  world.pivot.updateWorldMatrix(true, true)
  const inverse = world.pivot.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  const s = new THREE.Vector3()
  world.pivot.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.position) return
    box.setFromBufferAttribute(o.geometry.attributes.position as THREE.BufferAttribute).getSize(s)
    meshes.push({ mesh: o, size: Math.sqrt(s.x * s.y + s.y * s.z + s.x * s.z) + 0.02 })
  })
  if (!meshes.length) return out
  const total = meshes.reduce((sum, m) => sum + m.size, 0)
  const r = random(seed)
  const p = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  let i = 0
  meshes.forEach(({ mesh, size }, k) => {
    const share = k === meshes.length - 1 ? COUNT - i : Math.min(COUNT - i, Math.round((size / total) * COUNT))
    if (share <= 0) return
    const sampler = Object.assign(new MeshSurfaceSampler(mesh), { randomFunction: r }).build()
    matrix.multiplyMatrices(inverse, mesh.matrixWorld)
    for (let n = 0; n < share; n++, i++) {
      sampler.sample(p)
      p.applyMatrix4(matrix).toArray(out, i * 3)
    }
  })
  return out
}

/** One object falls apart into points that land as the next one. Positions are mixed on screen, so both cameras fit. */
export class MorphPoints {
  readonly scene = new THREE.Scene()
  private geometry = new THREE.BufferGeometry()
  private material: THREE.ShaderMaterial
  private key = ''
  private known = new WeakMap<WorldScene, { version: number; at: Float32Array }>()

  constructor() {
    const r = random(77)
    const seeds = new Float32Array(COUNT * 3).map(() => r())
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uT: { value: 0 }, uFrom: { value: new THREE.Matrix4() }, uTo: { value: new THREE.Matrix4() }, uTime: { value: 0 },
        uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uAspect: { value: 1 }, uSize: { value: 1 },
      },
      vertexShader: `attribute vec3 aFrom, aTo, aSeed; uniform mat4 uFrom, uTo; uniform float uT, uTime, uAspect, uSize;
        varying float vA; varying float vMix;
        void main() {
          vec4 a = uFrom * vec4(aFrom, 1.); vec4 b = uTo * vec4(aTo, 1.);
          float wait = aSeed.x * .34;
          float e = clamp((uT - .08 - wait) / .52, 0., 1.); e = e * e * (3. - 2. * e);
          vec2 pa = a.xy / max(a.w, .2); vec2 pb = b.xy / max(b.w, .2);
          vec2 p = mix(pa, pb, e);
          // a slow whirl while they are on their way
          float air = sin(e * 3.1416);
          float turn = (aSeed.y - .5) * 5. + uTime * .25;
          vec2 off = vec2(cos(turn + p.y * 3.), sin(turn + p.x * 3.)) * air * (.12 + .75 * aSeed.z * aSeed.z);
          p += off * vec2(1. / uAspect, 1.) * vec2(1.25, .85);
          gl_Position = vec4(p, 0., 1.);
          vA = smoothstep(.0, .1, uT - wait * .25) * (1. - smoothstep(.86, 1., uT)) * (.35 + .65 * aSeed.y);
          vMix = e;
          gl_PointSize = uSize * (1.1 + 2.6 * aSeed.z * aSeed.z) * (1. + air * .9);
        }`,
      fragmentShader: `uniform vec3 uA, uB; varying float vA, vMix;
        void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(mix(uA, uB, vMix) * vA * smoothstep(.5, .15, d) * 1.5, 1.); }`,
    })
    const points = new THREE.Points(this.geometry, this.material)
    points.frustumCulled = false
    this.scene.add(points)
  }

  /** Points of one object, taken once. */
  private of(world: WorldScene, seed: number) {
    const known = this.known.get(world)
    if (known?.version === world.version) return known.at
    const at = sample(world, seed)
    this.known.set(world, { version: world.version, at })
    return at
  }

  /** Work ahead: takes the points of at most one object per call. True when both are there. */
  ahead(from: WorldScene, to: WorldScene): boolean {
    for (const [world, seed] of [[from, 3], [to, 9]] as const) {
      if (this.known.get(world)?.version === world.version) continue
      this.of(world, seed)
      return false
    }
    return true
  }

  prepare(from: WorldScene, to: WorldScene, id: string) {
    const key = `${id}|${from.version}|${to.version}`
    if (key === this.key) return
    this.key = key
    this.geometry.setAttribute('aFrom', new THREE.BufferAttribute(this.of(from, 3), 3))
    this.geometry.setAttribute('aTo', new THREE.BufferAttribute(this.of(to, 9), 3))
    this.geometry.setAttribute('position', this.geometry.attributes.aFrom)
  }

  update(t: number, from: WorldScene, to: WorldScene, time: number, pixelRatio: number, share: number) {
    const u = this.material.uniforms
    const project = (w: WorldScene, out: THREE.Matrix4) => {
      w.pivot.updateWorldMatrix(true, false)
      out.multiplyMatrices(w.camera.projectionMatrix, w.camera.matrixWorldInverse).multiply(w.pivot.matrixWorld)
    }
    project(from, u.uFrom.value)
    project(to, u.uTo.value)
    u.uT.value = t
    u.uTime.value = time
    u.uAspect.value = from.camera.aspect
    u.uSize.value = pixelRatio
    u.uA.value.copy(from.kit.look.accent).lerp(from.kit.look.light, 0.4)
    u.uB.value.copy(to.kit.look.accent).lerp(to.kit.look.light, 0.4)
    this.geometry.setDrawRange(0, Math.round(COUNT * share))
  }

  dispose() { this.geometry.dispose(); this.material.dispose() }
}
