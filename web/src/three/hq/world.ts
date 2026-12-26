import * as THREE from 'three'
import { DECKS, DEPARTMENTS } from '../layout'
import { MAT, color, glow } from '../materials'
import { createDetail } from './detail'
import plan from './plan.json'

const N = DEPARTMENTS.length

/** Values that several materials share. They hold the same object, so setting one here reaches all of them. */
export type World = ReturnType<typeof createWorld>

export function createWorld() {
  const detail = createDetail()
  const lampDirection = plan.lamps.map(({ at, to }) => new THREE.Vector3(...to).sub(new THREE.Vector3(...at)).normalize())
  const moon = new THREE.DirectionalLight()
  /** depth of everything solid, at the size of the air: where the air ends, and where water meets rock */
  const depth = new THREE.WebGLRenderTarget(4, 4, {
    depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  })
  return {
    detail, moon, depth,
    /** the model is there */
    arrived: false,
    /** every shader and the surfaces are there; before that nothing is drawn */
    awake: false,
    surfaces: Promise.resolve(false),
    /** scenes of their own, with shaders that have to be made as well */
    apart: new Set<THREE.Scene>(),
    /** holds the whole base */
    root: null as THREE.Group | null,
    uniforms: {
      uDetail: { value: detail.texture },
      uTime: { value: 0 },
      uDawn: { value: 0 },
      /** 0..1: the base comes out of the dark once its model is there */
      uArrive: { value: 0 },
      /** 0..1: sky and water, a moment earlier */
      uWake: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonColor: { value: new THREE.Color() },
      uRimColor: { value: new THREE.Color() },
      uAirColor: { value: new THREE.Color() },
      uLift: { value: Array<number>(DECKS).fill(0) },
      uFocus: { value: -1 },
      uOpen: { value: 0 },
      uCentre: { value: new THREE.Vector3() },
      uActive: { value: Array<number>(N).fill(0) },
      uDim: { value: Array<number>(N).fill(0) },
      uTrim: { value: Array<number>(N).fill(0) },
      uPending: { value: Array<number>(N).fill(0) },
      uStrip: { value: Array.from({ length: N }, () => new THREE.Color()) },
      uHatch: { value: Array<number>(N).fill(0) },
      uPlace: { value: DEPARTMENTS.map(({ key }) => new THREE.Vector3(...(plan.modules[key].at as [number, number, number]))) },
      uPulse: { value: -1 },
      /** the gate of the command post, the lamps outside, the lamps under water */
      uCore: { value: 0 },
      uCoreColor: { value: color(MAT.coreColumn.emissive) },
      uLamp: { value: 1 },
      uLampColor: { value: color(MAT.lamp.color) },
      uBasin: { value: 1 },
      uBasinColor: { value: color(MAT.basin.color) },
      uBasinAt: { value: plan.basin.map((p) => new THREE.Vector3(p[0], p[1], p[2])) },
      uLampAt: { value: plan.lamps.map(({ at }) => new THREE.Vector3(...at)) },
      uLampTo: { value: lampDirection },
      /** cosine of the edge, and power */
      uLampCone: { value: plan.lamps.map((l) => new THREE.Vector2(Math.cos((l.angle * Math.PI) / 180), l.power)) },
      uWarm: { value: glow(MAT.floorLight.emissive, MAT.floorLight.glow) },
    },
    dispose() {
      detail.dispose()
      depth.depthTexture?.dispose()
      depth.dispose()
      moon.dispose()
    },
  }
}

/**
 * Makes the shaders of `what` in the background, for the kind of buffer the base is drawn into: a mirror, the film or
 * the composer, never straight to the screen. Lights count, so the hidden root is visible for this one moment.
 */
export function compileFor(world: World, gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, what: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene): Promise<unknown> {
  const before = gl.getRenderTarget()
  const shown = world.root?.visible ?? true
  if (world.root) world.root.visible = true
  gl.setRenderTarget(target)
  const made = gl.compileAsync(what, camera, scene)
  gl.setRenderTarget(before)
  if (world.root) world.root.visible = shown
  return made.catch(() => null)
}

/** How many lamps the lists above hold, for the shaders. */
export const LAMPS = plan.lamps.length
