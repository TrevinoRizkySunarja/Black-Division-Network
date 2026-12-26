import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { WATER_LEVEL, ramp } from '../layout'
import { FOG, LIGHT, MAT, REFLECT_LAYER, REFLECT_MASK, SKY, color } from '../materials'
import type { FrameRef } from './frame'
import { NOISE } from './glsl'
import { BASE_QUALITY } from './quality'
import type { World } from './world'

const blend = (a: string, b: string) => {
  const from = color(a)
  const to = color(b)
  return (out: THREE.Color, t: number) => out.copy(from).lerp(to, t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Clouds with a moon behind them, a few stars, and the far side of the water: a low coast with a handful of lights. */
function createSky(world: World) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      uZenith: { value: new THREE.Color() }, uMiddle: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uWake: world.uniforms.uWake, uDawn: world.uniforms.uDawn, uTime: world.uniforms.uTime, uMoon: world.uniforms.uMoonDir, uMoonColor: world.uniforms.uMoonColor,
      uAirColor: world.uniforms.uAirColor, uLight: { value: color(MAT.coast.color) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith, uMiddle, uHorizon, uMoon, uMoonColor, uLight, uAirColor;
      uniform float uDawn, uTime, uWake;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.);
        float around = atan(d.x, -d.z);
        vec3 c = mix(uHorizon, uMiddle, smoothstep(0., .16, h));
        c = mix(c, uZenith, smoothstep(.1, .62, h));
        c *= 1. + .5 * uDawn;
        // long torn clouds; the ones near the moon carry its light on their edges
        vec2 q = d.xz / (h + .12);
        float cloud = fbm(q * vec2(.5, .95) + vec2(uTime * .002, 0.));
        float fine = fbm(q * vec2(1.7, 3.1) - vec2(uTime * .003, 0.));
        float cover = smoothstep(.38, .72, cloud * .72 + fine * .32);
        // the moon itself hides in the clouds, low behind the rock on the left; that keeps its glow in the frame
        vec3 lamp = normalize(mix(vec3(-.2, .30, -.95), vec3(-.86, .16, -.5), uDawn));
        float near = max(dot(d, lamp), 0.);
        float halo = pow(near, 7.) * .018 + pow(near, 34.) * .075 + pow(near, 260.) * .12;
        c += uMoonColor * halo * mix(.32, 1., (1. - cover) + fine * .4) * (1. - .55 * uDawn);
        c *= 1. - .55 * cover * (1. - .8 * uDawn) * smoothstep(.02, .2, h);
        c += uMoonColor * .010 * cover * pow(near, 3.) * fine;
        // first light: one narrow pale band low over the water, on the side where the day comes, and steel blue above it
        float side = pow(max(dot(normalize(d.xz), normalize(vec2(-.62, -.78))) * .5 + .5, 0.), 9.);
        c += (vec3(1., .82, .64) * exp(-h * 38.) * 9. + vec3(.30, .46, .60) * exp(-h * 7.) * .2) * uDawn * side;
        c = mix(c, c * (.7 + .6 * fine), uDawn * smoothstep(.02, .2, h));
        // stars, only where the sky is open
        vec2 cell = vec2(around * 90., d.y * 110.);
        float s = hash21(floor(cell));
        float dotted = smoothstep(.35, .0, length(fract(cell) - .5)) * step(.9925, s);
        c += vec3(.6, .75, .9) * dotted * .22 * (1. - cover) * (1. - uDawn) * smoothstep(.08, .3, h);
        // the coast: a black ridge with a few lights, half lost in the air
        float ridge = .012 + .020 * vnoise(vec2(around * 7., 1.)) + .008 * vnoise(vec2(around * 31., 4.)) - .012 * smoothstep(.2, 1.1, abs(around + .35));
        float land = smoothstep(.0012, -.0012, d.y - ridge);
        c = mix(c, mix(vec3(.0012, .002, .0028), uAirColor * .5, .5), land);
        vec2 grid = vec2(around * 260., d.y * 420.);
        float lit = step(.978, hash21(floor(grid) + 3.)) * step(d.y, ridge * .7) * step(.0015, d.y);
        float spot = smoothstep(.5, .05, length(fract(grid) - .5));
        c += uLight * lit * spot * (.35 + .65 * hash21(floor(grid))) * mix(1.1, .25, uDawn) * step(.45, vnoise(vec2(around * 9., 7.)));
        // below the horizon the water takes over; this is only what a mirror sees at its edge
        c = mix(c, uAirColor, smoothstep(.0, -.02, d.y));
        gl_FragColor = vec4(c * uWake, 1.);
      }`,
  })
}

/** Soft panels in a dark room: what steel and wet stone reflect. Cold from above, one long cold edge, a little warmth low down. */
function buildEnvironment(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  const add = (hex: string, power: number, size: [number, number], at: [number, number, number]) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: color(hex).multiplyScalar(power), side: THREE.DoubleSide }),
    )
    panel.position.set(...at)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#05080A', side: THREE.BackSide }),
  )
  room.add(shell)
  add('#A9C6DE', 3.4, [10, 3], [-10, 9, -4])
  add('#A9C6DE', 0.7, [16, 1.2], [0, 3.2, 15])
  add('#7FA0B8', 0.8, [2, 9], [12, 6, 6])
  add('#A9C6DE', 0.5, [18, 1], [-14, 1.4, 2])
  add('#FFB066', 0.7, [3, 1], [5, 1.5, 12])
  add('#FFB066', 0.6, [2, 1], [-7, 1.2, 10])
  const pmrem = new THREE.PMREMGenerator(gl)
  const target = pmrem.fromScene(room, 0.03)
  pmrem.dispose()
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
  return target
}

/** Sky, the one moon, and what is left of its light in the shade. All of it blends towards a cold morning with `dawn`. */
export const Atmosphere = memo(function Atmosphere({ frame, world }: { frame: FrameRef; world: World }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const sky = useRef<THREE.Mesh>(null)
  const parts = useMemo(() => {
    const { night, dawn } = LIGHT
    const key = world.moon
    key.castShadow = true
    key.shadow.bias = -0.0006
    key.shadow.normalBias = 0.035
    key.shadow.radius = 5
    const c = key.shadow.camera
    c.left = -15
    c.right = 15
    c.bottom = -12
    c.top = 12
    c.near = 1
    c.far = 64
    key.target.position.set(1, 0.6, 3)
    const hemi = new THREE.HemisphereLight()
    // the mirrors only see layer 1, and lights follow layers too
    for (const light of [key, hemi]) light.layers.enable(REFLECT_LAYER)
    return {
      key, hemi,
      sky: createSky(world),
      dome: new THREE.SphereGeometry(140, 32, 24),
      fog: new THREE.FogExp2(FOG.night.color, FOG.night.density),
      from: new THREE.Vector3(...night.keyFrom).normalize(),
      to: new THREE.Vector3(...dawn.keyFrom).normalize(),
      mixes: {
        zenith: blend(SKY.night.zenith, SKY.dawn.zenith),
        middle: blend(SKY.night.middle, SKY.dawn.middle),
        horizon: blend(SKY.night.horizon, SKY.dawn.horizon),
        fog: blend(FOG.night.color, FOG.dawn.color),
        key: blend(night.key, dawn.key),
        rim: blend(night.rim, dawn.rim),
        hemiSky: blend(night.sky, dawn.sky),
        hemiGround: blend(night.ground, dawn.ground),
      },
    }
  }, [world])

  useEffect(() => {
    const environment = buildEnvironment(gl)
    const before = { fog: scene.fog, environment: scene.environment, exposure: gl.toneMappingExposure }
    scene.fog = parts.fog
    scene.environment = environment.texture
    return () => {
      scene.fog = before.fog
      scene.environment = before.environment
      gl.toneMappingExposure = before.exposure
      environment.dispose()
    }
  }, [gl, scene, parts])
  useEffect(() => () => {
    for (const p of [parts.sky, parts.dome, parts.hemi]) p.dispose()
  }, [parts])

  useFrame(({ camera }) => {
    const { state, quality } = frame.current
    const d = ramp(0, 1, state.dawn)
    const { mixes, key, hemi, fog } = parts
    const { night, dawn } = LIGHT
    const u = world.uniforms
    const direction = u.uMoonDir.value.copy(parts.from).lerp(parts.to, d).normalize()
    key.position.copy(key.target.position).addScaledVector(direction, 34)
    mixes.key(key.color, d)
    key.intensity = mix(night.keyPower, dawn.keyPower, d)
    u.uMoonColor.value.copy(key.color).multiplyScalar(key.intensity * 0.27)
    const size = BASE_QUALITY[quality].shadowMap
    if (key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size)
      key.shadow.radius = (5 * size) / 2048 // counted in texels; the soft edge stays as wide
      key.shadow.map?.dispose()
      key.shadow.map = null
      gl.shadowMap.needsUpdate = true
    }
    mixes.rim(u.uRimColor.value, d)
    mixes.hemiSky(hemi.color, d)
    mixes.hemiGround(hemi.groundColor, d)
    hemi.intensity = mix(night.hemi, dawn.hemi, d)
    scene.environmentIntensity = mix(0.55, 0.6, d)
    gl.toneMappingExposure = 1.9 // the portal; the film has its own

    mixes.fog(fog.color, d)
    u.uAirColor.value.copy(fog.color)
    fog.density = mix(FOG.night.density, FOG.dawn.density, d)

    // the sky travels with the camera, so no pose can reach its edge
    sky.current?.position.set(camera.position.x, WATER_LEVEL, camera.position.z)
    const air = parts.sky.uniforms
    mixes.zenith(air.uZenith.value, d)
    mixes.middle(air.uMiddle.value, d)
    mixes.horizon(air.uHorizon.value, d)
  }, -1)

  return (
    <>
      <primitive object={parts.key} dispose={null} />
      <primitive object={parts.key.target} dispose={null} />
      <primitive object={parts.hemi} dispose={null} />
      <mesh ref={sky} geometry={parts.dome} material={parts.sky} renderOrder={-10} frustumCulled={false} raycast={() => null} layers-mask={REFLECT_MASK} />
    </>
  )
})
