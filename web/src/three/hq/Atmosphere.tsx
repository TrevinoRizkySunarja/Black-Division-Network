import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ramp } from '../layout'
import { FOG, LIGHT, MAT, REFLECT_LAYER, REFLECT_MASK, SKY, color } from '../materials'
import type { FrameRef } from './frame'
import { LINE, NOISE } from './glsl'

const blend = (a: string, b: string) => {
  const from = color(a)
  const to = color(b)
  return (out: THREE.Color, t: number) => out.copy(from).lerp(to, t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Repeatable random numbers: the city looks the same on every visit. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SUN = new THREE.Vector3(...LIGHT.dawn.keyFrom).normalize()

function createSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uMiddle: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uDawn: { value: 0 },
      uSun: { value: SUN },
      uSunColor: { value: color(LIGHT.dawn.key) },
      uCity: { value: color(MAT.city.color) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith, uMiddle, uHorizon, uSun, uSunColor, uCity;
      uniform float uDawn;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.);
        vec3 c = mix(uHorizon, uMiddle, smoothstep(-.02, mix(.2, .15, uDawn), h));
        c = mix(c, uZenith, smoothstep(mix(.1, .07, uDawn), mix(.7, .36, uDawn), h));
        // the glow of the city under the clouds
        c += uCity * .016 * exp(-h * 7.) * (1. - uDawn);
        // at dawn the warmth sits on the side of the sun
        float side = dot(normalize(d.xz), normalize(uSun.xz)) * .5 + .5;
        c = mix(c, mix(uMiddle, c, .35 + .65 * side), uDawn * (1. - smoothstep(0., .3, h)));
        // the sun, just above the roofs
        float near = max(dot(d, normalize(vec3(uSun.x, .012, uSun.z))), 0.);
        c += uSunColor * uDawn * (pow(near, 18.) * .26 + pow(near, 260.) * .5 + pow(near, 6000.) * 2.);
        // long, thin cloud bands
        float cloud = fbm(vec2(atan(d.x, d.z) * 3.1, h * 26.));
        c *= 1. + (cloud - .5) * mix(.5, .75, uDawn) * smoothstep(0., .08, h);
        gl_FragColor = vec4(c, 1.);
      }`,
  })
}

function buildCity() {
  const rnd = random(7)
  const count = 260
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      uniforms: {
        uFog: { value: new THREE.Color() },
        uLight: { value: color(MAT.city.color) },
        uPower: { value: 1 },
        uBody: { value: new THREE.Color() },
        uDawn: { value: 0 },
      },
      vertexShader: `
        varying vec3 vP;
        varying vec3 vN;
        varying float vSeed;
        varying float vDist;
        void main() {
          vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vP = position * size; vN = normal;
          vSeed = instanceMatrix[3].x * 1.37 + instanceMatrix[3].z;
          vec4 w = instanceMatrix * vec4(position, 1.);
          vDist = length(w.xz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        varying vec3 vP;
        varying vec3 vN;
        varying float vSeed;
        varying float vDist;
        uniform vec3 uFog, uLight, uBody;
        uniform float uPower, uDawn;
        ${NOISE}
        void main() {
          vec2 q = vec2(abs(vN.x) > .5 ? vP.z : vP.x, vP.y) / vec2(.3, .3);
          vec2 cell = floor(q);
          vec2 f = fract(q);
          float r = hash21(cell + floor(vSeed * 3.));
          float pane = step(.2, f.x) * step(f.x, .8) * step(.3, f.y) * step(f.y, .75);
          float blurred = clamp(max(fwidth(q.x), fwidth(q.y)) * 1.4 - .4, 0., 1.);
          float lit = step(.88, r) * pow(fract(r * 91.), 2.) * mix(pane, .28, blurred);
          lit *= step(abs(vN.y), .5);
          float haze = mix(.62, .93, smoothstep(40., 80., vDist));
          haze = mix(1., haze, smoothstep(-.5, 5., vP.y) * .6 + .4);
          vec3 c = mix(uBody, uFog, haze) * mix(1., .8, smoothstep(0., 8., vP.y));
          // at dawn one side of every block catches the sun
          c *= 1. + uDawn * .45 * dot(vN, vec3(.95, 0., -.32));
          c += uLight * uPower * lit * (1. - haze) * 1.1;
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
    count,
  )
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2
    const r = 40 + Math.pow(rnd(), 0.8) * 42
    // clusters: some directions have a skyline, others stay low
    const cluster = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(a * 3 + 0.9), 2)
    const tall = 1.4 + cluster * Math.pow(rnd(), 2.2) * 11
    q.setFromAxisAngle(up, Math.round(rnd() * 4) * 0.4)
    m.compose(
      new THREE.Vector3(Math.sin(a) * r, -0.8, Math.cos(a) * r), q,
      new THREE.Vector3(1.4 + rnd() * 2.6, tall, 1.4 + rnd() * 2.6),
    )
    mesh.setMatrixAt(i, m)
  }
  mesh.frustumCulled = false
  mesh.layers.enable(REFLECT_LAYER)
  mesh.raycast = () => {}
  return mesh
}

/** Street lights on a street grid, far out on the plain. */
function buildStreets() {
  const rnd = random(23)
  const position: number[] = []
  const size: number[] = []
  while (size.length < 1500) {
    const a = rnd() * Math.PI * 2
    const r = 30 + Math.pow(rnd(), 0.7) * 58
    let x = Math.sin(a) * r
    let z = Math.cos(a) * r
    const step = 5.2
    if (rnd() < 0.5) x = Math.round(x / step) * step
    else z = Math.round(z / step) * step
    if (Math.hypot(x, z) < 28) continue
    position.push(x, -0.6 + rnd() * 0.12, z)
    size.push(0.5 + rnd() * rnd() * 1.2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  return g
}

function buildRain(count = 800) {
  const rnd = random(41)
  const position: number[] = []
  const end: number[] = []
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * 34
    const y = rnd() * 17
    const z = (rnd() - 0.5) * 34
    const length = 0.16 + rnd() * 0.24
    for (const e of [0, 1]) {
      position.push(x, y, z)
      end.push(e * length, 9 + (i % 7) * 0.7)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 2))
  return g
}

/** A few soft light panels in a dark room: what the metal reflects. Built here, so nothing is downloaded. */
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
    new THREE.MeshBasicMaterial({ color: '#0C0C0B', side: THREE.BackSide }),
  )
  room.add(shell)
  add('#B9C0C6', 5, [9, 3], [-7, 10, 5])
  add('#B9C0C6', 2.2, [2, 12], [11, 5, 3])
  add('#ECE9E1', 2.4, [2, 10], [-6, 4, -11])
  // the warm band of the city, all the way round, so every facet of the metal has something to show
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3
    add('#D9CDB0', 0.5 + (i % 3) * 0.35, [7, 1.6], [Math.sin(a) * 14, 1.4, Math.cos(a) * 14])
    if (i % 2) add('#B9C0C6', 0.55 + (i % 3) * 0.3, [2.6, 9], [Math.sin(a) * 13, 6.5, Math.cos(a) * 13])
  }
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

/** Night air: lights, fog, sky, the city beyond, rain. All of it blends towards 07:00 with `dawn`. */
export const Atmosphere = memo(function Atmosphere({ frame }: { frame: FrameRef }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const sky = useRef<THREE.Mesh>(null)
  const parts = useMemo(() => {
    const night = LIGHT.night
    const dawn = LIGHT.dawn
    const key = new THREE.DirectionalLight()
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    key.shadow.radius = 3
    const c = key.shadow.camera
    c.left = c.bottom = -13
    c.right = c.top = 13
    c.near = 1
    c.far = 48
    const hemi = new THREE.HemisphereLight()
    const rim = new THREE.DirectionalLight()
    rim.position.set(5, 7, -14)
    // the mirror camera only sees layer 1, and lights follow layers too
    for (const light of [key, hemi, rim]) light.layers.enable(REFLECT_LAYER)
    const horizon = { value: new THREE.Color() }
    const dawnValue = { value: 0 }
    const groundMaterial = new THREE.MeshStandardMaterial({ color: '#090908', roughness: 1, metalness: 0 })
    groundMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uHorizon = horizon
      shader.uniforms.uDawn = dawnValue
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWorld;
          uniform vec3 uHorizon;
          uniform float uDawn;
          ${NOISE}${LINE}`)
        // plots and streets, the same grid the street lights stand on
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 plot = vWorld.xz / 5.2 + .5;
          vec2 id = floor(plot);
          float street = max(line((fract(plot.x) - .5) * 5.2, .16), line((fract(plot.y) - .5) * 5.2, .16));
          float soft = 1. - smoothstep(.15, .7, max(fwidth(plot.x), fwidth(plot.y)));
          diffuseColor.rgb *= 1. + soft * ((hash21(id + .5) - .5) * 1.1 + street * .9) * smoothstep(12., 20., length(vWorld.xz));`)
        // the plain dissolves into the sky, so there is no hard line at the horizon
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, smoothstep(mix(22., 34., uDawn), 118., length(vWorld.xz)));`)
    }
    return {
      key, hemi, rim, horizon, groundMaterial,
      dawn: dawnValue,
      ground: new THREE.CircleGeometry(138, 64).rotateX(-Math.PI / 2).translate(0, -0.74, 0),
      lamp: color(MAT.city.color),
      muted: color(SKY.dawn.middle),
      sky: createSky(),
      skyGeometry: new THREE.SphereGeometry(140, 32, 24),
      city: buildCity(),
      streets: buildStreets(),
      streetMaterial: new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: color(MAT.city.color) }, uPower: { value: 1 }, uDpr: { value: 1 } },
        vertexShader: `
          attribute float aSize;
          uniform float uDpr;
          varying float vPower;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mv;
            float s = aSize * uDpr * 95. / -mv.z;
            gl_PointSize = clamp(s, 1.2 * uDpr, 3.2 * uDpr);
            vPower = min(1., s / (1.2 * uDpr)) * smoothstep(100., 45., length(position.xz)) * (.35 + .65 * fract(aSize * 37.));
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uPower;
          varying float vPower;
          void main() {
            float d = length(gl_PointCoord - .5) * 2.;
            gl_FragColor = vec4(uColor * uPower, vPower * smoothstep(1., .2, d) * .62);
          }`,
      }),
      rain: buildRain(),
      rainMaterial: new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uColor: { value: color(MAT.rain.color) }, uOpacity: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `
          attribute vec2 aEnd;
          uniform float uTime;
          varying float vFade;
          void main() {
            vec3 p = position;
            float y = mod(p.y - uTime * aEnd.y, 17.) - .5;
            p.y = y + aEnd.x;
            p.x += aEnd.x * .07;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            vFade = step(0., p.y) * smoothstep(3., 9., -mv.z) * smoothstep(17., 13., y);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying float vFade;
          void main() { gl_FragColor = vec4(uColor * 1.3, uOpacity * vFade); }`,
      }),
      fog: new THREE.FogExp2(FOG.night.color, FOG.night.density),
      from: new THREE.Vector3(...night.keyFrom),
      to: new THREE.Vector3(...dawn.keyFrom),
      mixes: {
        zenith: blend(SKY.night.zenith, SKY.dawn.zenith),
        middle: blend(SKY.night.middle, SKY.dawn.middle),
        horizon: blend(SKY.night.horizon, SKY.dawn.horizon),
        fog: blend(FOG.night.color, FOG.dawn.color),
        key: blend(night.key, dawn.key),
        rim: blend(night.rim, dawn.rim),
        hemiSky: blend(night.sky, dawn.sky),
        hemiGround: blend(night.ground, dawn.ground),
        body: blend('#0D0D0B', '#241F1B'),
      },
    }
  }, [])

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
    for (const p of [parts.ground, parts.groundMaterial, parts.sky, parts.skyGeometry, parts.streets, parts.streetMaterial, parts.rain, parts.rainMaterial]) p.dispose()
    parts.city.geometry.dispose()
    ;(parts.city.material as THREE.Material).dispose()
    parts.city.dispose()
    parts.key.dispose()
    parts.hemi.dispose()
    parts.rim.dispose()
  }, [parts])

  /** The colour of the air at the horizon: the sky's own colour there, a little muted at dawn. */
  const haze = (out: THREE.Color, d: number) => {
    parts.mixes.horizon(out, d)
    out.lerp(parts.muted, d * 0.62)
    const lamp = 0.016 * (1 - d)
    out.r += parts.lamp.r * lamp
    out.g += parts.lamp.g * lamp
    out.b += parts.lamp.b * lamp
  }

  useFrame(({ camera }) => {
    const { state, time, open } = frame.current
    const d = ramp(0, 1, state.dawn)
    const { mixes, key, hemi, rim, fog } = parts
    const night = LIGHT.night
    const dawn = LIGHT.dawn
    // the light crosses the sky like a time-lapse, so the shadows sweep instead of jumping
    key.position.copy(parts.from).lerp(parts.to, d).setLength(24)
    mixes.key(key.color, d)
    key.intensity = mix(night.keyPower * 5.5, dawn.keyPower * 5, d)
    mixes.rim(rim.color, d)
    rim.intensity = mix(night.rimPower * 5, dawn.rimPower * 3, d)
    mixes.hemiSky(hemi.color, d)
    mixes.hemiGround(hemi.groundColor, d)
    hemi.intensity = mix(night.hemi * 1.8, dawn.hemi * 3, d)
    scene.environmentIntensity = mix(0.8, 0.9, d)
    gl.toneMappingExposure = mix(1, 1.1, d)

    mixes.fog(fog.color, d)
    // tuned for a camera about 14 units out; further back the air thins, so the building keeps its contrast
    fog.density = mix(FOG.night.density, FOG.dawn.density, d) * Math.min(1, 11 / camera.position.length())

    // the sky travels with the camera, so no pose can reach its edge
    sky.current?.position.set(camera.position.x, 0, camera.position.z)
    const air = parts.sky.uniforms
    mixes.zenith(air.uZenith.value, d)
    mixes.middle(air.uMiddle.value, d)
    mixes.horizon(air.uHorizon.value, d)
    air.uDawn.value = d
    parts.dawn.value = d

    const city = (parts.city.material as THREE.ShaderMaterial).uniforms
    haze(city.uFog.value, d)
    haze(parts.horizon.value, d)
    mixes.body(city.uBody.value, d)
    const power = mix(MAT.city.night, MAT.city.dawn, d)
    city.uPower.value = power
    city.uDawn.value = d
    parts.streetMaterial.uniforms.uPower.value = power * (1 - 0.4 * open)
    parts.streetMaterial.uniforms.uDpr.value = gl.getPixelRatio()

    parts.rainMaterial.uniforms.uTime.value = time
    parts.rainMaterial.uniforms.uOpacity.value = mix(MAT.rain.night, MAT.rain.dawn, d) * 1.4
  }, -1)

  return (
    <>
      <primitive object={parts.key} dispose={null} />
      <primitive object={parts.hemi} dispose={null} />
      <primitive object={parts.rim} dispose={null} />
      <mesh ref={sky} geometry={parts.skyGeometry} material={parts.sky} renderOrder={-10} frustumCulled={false} layers-mask={REFLECT_MASK} />
      <mesh geometry={parts.ground} material={parts.groundMaterial} receiveShadow />
      <primitive object={parts.city} dispose={null} />
      <points geometry={parts.streets} material={parts.streetMaterial} frustumCulled={false} />
      <lineSegments geometry={parts.rain} material={parts.rainMaterial} frustumCulled={false} renderOrder={5} />
    </>
  )
})
