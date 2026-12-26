import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mix, ramp } from '../film/curve'
import type { WorldKey } from '../worlds'
import type { Pattern } from './Backdrop'
import { Flock, type Place } from './Flock'
import type { BodyStyle, Kit } from './kit'

/** What makes one world different from the next, apart from its colours and its shots. */
export type Recipe = {
  body: BodyStyle
  pattern: Pattern
  /** strength of the light behind the object */
  glow: number
  /** strength of the glowing parts, 1 unless the studio used them for something that is only pale */
  lamp?: number
  /** 0..1, how much of the accent colour the coloured parts keep; lower when they are large */
  tint?: number
  /** how pale those pale parts are, 0..1 */
  paper?: number
  /** how far the parts move out */
  spread: number
  /** 0..1, how far they stand apart when the object is still closed */
  air?: number
  /** the way each part moves, for objects made of layers; without it parts move away from the middle */
  ways?: [number, number, number][]
  /** extra turn that shows the depth of the object on arrival */
  face?: number
  /** highest point of the object as it stands while the word is read, before scaling */
  top: number
  /** where the light of the exit starts, in the space of the object */
  heart: [number, number, number]
  flocks: (kit: Kit) => Flock[]
  /** how the small parts of the studio (float_1..3) are scattered */
  floats: Place
}

const TAU = Math.PI * 2
/** Loose around the object, never in front of it or in the text. */
const around = (near: number, far: number): Place => (p, s, f) => {
  const a = s.a * TAU + f.time * 0.03 * (s.b - 0.5)
  const r = mix(near, far, s.b) * (1 + f.open * 0.16)
  const come = ramp(-0.6 + s.c * 0.35, 0.1 + s.c * 0.25, f.w)
  p.position.set(Math.cos(a) * r * 1.35, (s.c - 0.5) * 4.4 + Math.sin(f.time * 0.5 + s.d * 9) * 0.07 - f.speed * (0.4 + s.d), Math.sin(a) * r * 0.8 - 0.7)
  if (f.tall) p.position.x *= 0.55
  p.rotation.set(s.b * 6 + f.time * 0.16 * (s.d - 0.5), s.c * 6 + f.time * 0.22 * (s.a - 0.5), s.a * 6)
  p.scale.setScalar((0.5 + s.d * 0.9) * come)
}

const sheet = (w: number, h: number, bend = 0.06) => {
  const g = new THREE.PlaneGeometry(w, h, 8, 2)
  const at = g.attributes.position
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin((at.getX(i) / w + 0.5) * Math.PI) * bend + at.getY(i) * 0.05)
  g.computeVertexNormals()
  return g
}
const twoSided = (color: THREE.Color, roughness = 0.6, glow = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, emissive: color, emissiveIntensity: glow })
const box = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r)
const HIDE = (p: THREE.Object3D) => p.scale.setScalar(0)

export const RECIPES: Record<WorldKey, Recipe> = {
  chatbots: {
    body: { color: '#151b10', roughness: 0.3, metalness: 0.6 }, pattern: 'ripples', glow: 0.72, spread: 0.62, top: 0.64, heart: [0, 0.05, 0],
    floats: around(1.8, 3.2),
    flocks: (kit) => [
      // small words on their way up
      new Flock(new THREE.SphereGeometry(0.16, 28, 18), kit.loose.glass, 22, (p, s, f) => {
        const up = (s.c + f.time * 0.012 * (0.5 + s.d) + f.w * 0.1) % 1
        const a = s.a * TAU
        const r = 1.6 + s.b * 2.6
        p.position.set(Math.cos(a) * r * (f.tall ? 0.5 : 1.25), (up - 0.5) * 6.4 - f.speed * s.d, Math.sin(a) * r * 0.7 - 1)
        p.scale.setScalar((0.25 + s.d * s.d * 1.5) * ramp(0, 0.12, up) * ramp(1, 0.88, up))
      }, 3, true),
    ],
  },
  software: {
    body: { color: '#0f1420', roughness: 0.32, metalness: 0.7 }, pattern: 'grid', glow: 1.05, spread: 0.62, air: 0.42, face: 0.42, tint: 0.16,
    // glass, screen, back and the laptop: one stack in depth, with the screen of the laptop coming off its base
    ways: [[0, 0, 0.8], [0, 0, 0.3], [0, 0, -0.3], [-0.3, 0.8, 0.1]], top: 0.73, heart: [0.1, 0.1, 0],
    floats: around(1.9, 3.1),
    flocks: (kit) => [
      // a floor of keys that ripples under the object
      new Flock(box(0.52, 0.2, 0.52, 0.05), kit.loose.body, 170, (p, s, f) => {
        const cols = 17
        const x = (s.i % cols) - (cols - 1) / 2
        const z = Math.floor(s.i / cols) - 5.5
        const d = Math.hypot(x, z)
        const wave = Math.sin(d * 0.9 - f.time * 1.1) * 0.05
        const come = ramp(-0.65 + d * 0.05, -0.05 + d * 0.05, f.w)
        p.position.set(x * 0.6, -1.95 + wave - (1 - come) * 2, z * 0.6 - 0.6)
        p.scale.setScalar(come)
      }, 2),
      new Flock(box(0.52, 0.03, 0.52, 0.012), kit.loose.accent, 16, (p, s, f) => {
        // the keys that are being pressed right now
        const cols = 17
        const cell = Math.floor(s.a * 170 + Math.floor(f.time * 0.35 + s.b * 4) * 37) % 170
        const x = (cell % cols) - (cols - 1) / 2
        const z = Math.floor(cell / cols) - 5.5
        const life = (f.time * 0.35 + s.b * 4) % 1
        const d = Math.hypot(x, z)
        p.position.set(x * 0.6, -1.84 + Math.sin(d * 0.9 - f.time * 1.1) * 0.05, z * 0.6 - 0.6)
        p.scale.setScalar(Math.sin(life * Math.PI) * 0.9 * ramp(0, 0.3, f.w))
      }, 4),
    ],
  },
  growth: {
    body: { color: '#2a1a12', roughness: 0.26, metalness: 0.9 }, pattern: 'rays', glow: 1.05, spread: 0.72, top: 0.52, heart: [0, 0, 0],
    floats: around(1.9, 3.2),
    flocks: (kit) => [
      // scattered points come in from the left, pass the lens and leave as one beam
      new Flock(new THREE.SphereGeometry(0.03, 8, 6), kit.loose.light, 260, (p, s, f) => {
        const t = (s.a + f.time * 0.05 * (0.6 + s.b * 0.8)) % 1
        const spread = f.tall ? 0.55 : 1
        const x = mix(-5.4, 5.4, t) * spread
        const wide = t < 0.5 ? (1 - t * 2) ** 0.8 : 0
        const beam = t >= 0.5 ? 0.05 + (t - 0.5) * 0.12 : 0
        p.position.set(x, (s.c - 0.5) * 5.4 * wide + (s.c - 0.5) * beam, (s.d - 0.5) * 5 * wide - 0.4 + (s.d - 0.5) * beam)
        p.scale.setScalar((0.45 + s.b * 0.9) * ramp(0, 0.1, t) * ramp(1, 0.86, t) * ramp(-0.5, 0.1, f.w))
      }, 6, true),
    ],
  },
  admin: {
    body: { color: '#2c2820', roughness: 0.42, metalness: 0.55 }, pattern: 'folds', glow: 0.6, lamp: 0.1, paper: 0.55, spread: 0.55, top: 0.62, heart: [0, 0, 0],
    floats: around(2, 3.2),
    flocks: (kit) => [
      // loose sheets fly in on a wide curve and calm down as they come closer
      new Flock(sheet(0.52, 0.72), twoSided(kit.look.light.clone().lerp(kit.look.accent, 0.5).multiplyScalar(0.26), 0.85), 30, (p, s, f) => {
        const t = (s.a + f.time * 0.035 * (0.7 + s.b * 0.6) + f.w * 0.05) % 1
        const calm = ramp(0.45, 0.95, t)
        const a = -2.6 + t * 2.6 + s.b * 0.5
        const r = mix(5.4, 2.5, t) + s.c * 1.2
        p.position.set(Math.sin(a) * r * (f.tall ? 0.6 : 1.15), mix(2.6, 0.3, t) * (s.d - 0.32) * 1.8 - f.speed * 0.7 * s.c, Math.cos(a) * r * 0.6 - 2.2)
        const wild = 1 - calm
        p.rotation.set(-0.4 + Math.sin(f.time * 0.9 + s.a * 20) * wild * 1.2, a + s.c * 3 * wild, Math.cos(f.time * 0.7 + s.b * 20) * wild)
        p.scale.setScalar(ramp(0, 0.12, t) * ramp(1, 0.9, t) * ramp(-0.6, 0.05, f.w))
      }, 7, true),
    ],
  },
  ads: {
    body: { color: '#1c0c10', roughness: 0.3, metalness: 0.75 }, pattern: 'beam', glow: 1.05, spread: 0.6, top: 0.84, heart: [0.62, 0.02, 0.1],
    floats: around(1.9, 3.2),
    flocks: (kit) => [
      // posters thrown out by the horn
      new Flock(sheet(0.62, 0.86, 0.03), twoSided(kit.look.accent.clone().lerp(kit.look.light, 0.2).multiplyScalar(0.42), 0.6), 22, (p, s, f) => {
        const t = (s.a + f.time * 0.03 * (0.7 + s.b)) % 1
        const r = 0.9 + t * 5.4
        const a = (s.b - 0.5) * 1.15 + 0.12
        const away = (s.c - 0.5) * 2.4 * t
        p.position.set(Math.cos(a) * r * (f.tall ? 0.42 : 1), Math.sin(a) * r * 1.05 + (f.tall ? (s.d - 0.5) * 3.6 * t : 0) - f.speed * s.d, away - 1.5 - t * 0.8)
        p.rotation.set(f.time * 0.2 * (s.d - 0.5) + s.a * 5, 0.5 + s.b * 2 + f.time * 0.1, s.c * 5)
        p.scale.setScalar((0.35 + t * 0.75) * ramp(0, 0.1, t) * ramp(1, 0.82, t) * ramp(-0.45, 0.1, f.w))
      }, 8, true),
    ],
  },
  faceless: {
    body: { color: '#1a1630', roughness: 0.24, metalness: 0.35, clearcoat: 1 }, pattern: 'halo', glow: 0.8, lamp: 0.72, spread: 0.5, top: 0.8, heart: [0, 0.32, 0],
    floats: around(1.9, 3),
    flocks: (kit) => [
      // a strip of film frames turning around the head
      new Flock(box(0.5, 0.32, 0.018, 0.006), kit.loose.body, 26, (p, s, f) => {
        const a = (s.i / s.n) * TAU + f.time * 0.06 + f.w * 0.5
        const r = f.tall ? 1.65 : 2.75
        p.position.set(Math.sin(a) * r, Math.sin(a * 2 + 0.6) * 0.34 - 0.15, Math.cos(a) * r * 0.85)
        p.rotation.set(0, a, Math.cos(a * 2 + 0.6) * 0.14)
        // the front of the strip opens, so it never hides the head
        p.scale.setScalar(ramp(-0.65, -0.05, f.w - (s.i / s.n) * 0.25) * ramp(0.75, 0.35, Math.cos(a)))
      }, 9),
      new Flock(box(0.42, 0.24, 0.006, 0.002), kit.loose.accent, 26, (p, s, f) => {
        const a = (s.i / s.n) * TAU + f.time * 0.06 + f.w * 0.5
        const r = (f.tall ? 1.65 : 2.75) + 0.012
        p.position.set(Math.sin(a) * r, Math.sin(a * 2 + 0.6) * 0.34 - 0.15, Math.cos(a) * r * 0.85)
        p.rotation.set(0, a, Math.cos(a * 2 + 0.6) * 0.14)
        const lit = Math.sin(f.time * 0.8 + s.i * 1.7) > -0.2 ? 1 : 0.0001
        p.scale.setScalar(ramp(-0.65, -0.05, f.w - (s.i / s.n) * 0.25) * ramp(0.75, 0.35, Math.cos(a)) * lit)
      }, 9),
    ],
  },
  data: {
    body: { color: '#0e2024', roughness: 0.34, metalness: 0.6 }, pattern: 'contours', glow: 0.95, spread: 0.55, top: 0.48, heart: [0, 0, 0],
    floats: around(1.9, 3.2),
    flocks: (kit) => {
      const height = (x: number, z: number, t: number) =>
        0.22 + 1.5 * Math.exp(-((x + 4.2) ** 2 + (z + 3) ** 2) * 0.16) + 1.9 * Math.exp(-((x - 4.8) ** 2 + (z + 2.4) ** 2) * 0.14)
        + 0.24 * Math.sin(x * 1.3 + t * 0.25) * Math.cos(z * 1.1 - t * 0.2) + 0.2
      const cell = (i: number) => ({ x: ((i % 25) - 12) * 0.46, z: (Math.floor(i / 25) - 11) * 0.46 + 1.6 })
      return [
        // the landscape around the object
        new Flock(box(0.3, 1, 0.3, 0.03).translate(0, 0.5, 0), kit.loose.body, 400, (p, s, f) => {
          const { x, z } = cell(s.i)
          const come = ramp(-0.6 + Math.hypot(x, z) * 0.05, 0.1 + Math.hypot(x, z) * 0.05, f.w)
          p.position.set(x, -2.1, z)
          p.scale.set(1, Math.max(0.03, height(x, z, f.time) * come), 1)
          if (Math.hypot(x, z) < 1.1) p.scale.y *= 0.25
        }, 10),
        // and its lit tops
        new Flock(box(0.3, 0.03, 0.3, 0.01), kit.loose.accent, 400, (p, s, f) => {
          const { x, z } = cell(s.i)
          const come = ramp(-0.6 + Math.hypot(x, z) * 0.05, 0.1 + Math.hypot(x, z) * 0.05, f.w)
          const h = Math.max(0.03, height(x, z, f.time) * come) * (Math.hypot(x, z) < 1.1 ? 0.25 : 1)
          p.position.set(x, -2.1 + h, z)
          if (s.a > 0.26 || come < 0.1) HIDE(p)
        }, 10),
        // the cloud it rises from
        new Flock(new THREE.SphereGeometry(0.022, 8, 6), kit.loose.light, 190, (p, s, f) => {
          const a = s.a * TAU + f.time * 0.04
          const r = 1.1 + s.b * 3.8
          p.position.set(Math.cos(a) * r * (f.tall ? 0.5 : 1), -1.4 + s.c * 3.6 + Math.sin(f.time * 0.4 + s.d * 9) * 0.1 - f.speed * s.d, Math.sin(a) * r * 0.7 - 0.6)
          p.scale.setScalar((0.4 + s.d * 1.2) * ramp(-0.6, 0, f.w))
        }, 11, true),
      ]
    },
  },
  books: {
    body: { color: '#cdbb98', roughness: 0.78, metalness: 0, clearcoat: 0 }, pattern: 'bokeh', glow: 1, lamp: 0.02, paper: 0.26, spread: 0.7, top: 0.74, heart: [0, 0, 0.05],
    floats: around(1.9, 3.2),
    flocks: (kit) => [
      // pages take off in a spiral
      new Flock(sheet(0.46, 0.64, 0.1), twoSided(kit.look.light.clone().lerp(kit.look.accent, 0.3).multiplyScalar(0.4), 0.8), 60, (p, s, f) => {
        const t = (s.a + f.time * 0.028 * (0.8 + s.b * 0.5) + f.w * 0.06) % 1
        const a = t * 7.5 + s.b * 1.1
        const r = 0.35 + t * (f.tall ? 1.5 : 3.5)
        p.position.set(Math.cos(a) * r, -0.5 + t * 3.9 - f.speed * s.c, Math.sin(a) * r * 0.85 - 0.5)
        p.rotation.set(1.1 + Math.sin(f.time * 1.3 + s.a * 30) * 0.4, -a, 0.4 + Math.sin(f.time + s.c * 20) * 0.35)
        p.scale.setScalar(ramp(0.02, 0.22, t) * ramp(1, 0.84, t) * ramp(-0.5, 0.1, f.w) * (0.55 + s.d * 0.6))
      }, 12, true),
    ],
  },
  trading: {
    body: { color: '#10201a', roughness: 0.36, metalness: 0.65 }, pattern: 'levels', glow: 0.9, lamp: 0.42, spread: 0.55, top: 0.58, heart: [0, 0, 0],
    floats: around(1.9, 3.2),
    flocks: (kit) => {
      // two walls of candles, a canyon with the object at its end
      const N = 92
      const wall = (i: number, tall: boolean) => {
        const side = i % 2 ? 1 : -1
        const row = Math.floor(i / 2)
        const layer = row % 2
        const k = Math.floor(row / 2)
        const walk = Math.sin(k * 0.55 + layer * 2 + side) * 0.55 + Math.sin(k * 1.31 + side * 2) * 0.34
        return { x: side * ((tall ? 1.4 : 3.7) + layer * 0.95), z: 2.6 - k * 0.5, y: walk + layer * 0.7 - (tall ? 0.25 : 1.05), h: 0.5 + 0.9 * Math.abs(Math.sin(k * 2.7 + layer + side)), down: Math.sin(k * 3.7 + side + layer * 1.3) > 0.42 }
      }
      const come = (i: number, w: number) => ramp(-0.68 + (i / N) * 0.4, -0.2 + (i / N) * 0.4, w)
      const candle = (down: boolean): Place => (p, s, f) => {
        const c = wall(s.i, f.tall)
        const on = come(s.i, f.w)
        p.position.set(c.x, c.y - (1 - on) * 2, c.z)
        p.scale.set(1, c.h, 1)
        // on a phone the nearest candles step aside for the five roles
        if (f.tall && c.z > -2.6) p.scale.multiplyScalar(1 - f.team)
        if (c.down !== down || on < 0.01) HIDE(p)
      }
      const red = new THREE.MeshStandardMaterial({ color: kit.look.light.clone().multiplyScalar(0.4), roughness: 0.4, metalness: 0.2, emissive: kit.look.light, emissiveIntensity: 0.04 })
      return [
        new Flock(box(0.3, 1, 0.3, 0.03), kit.loose.accent, N, candle(false), 13),
        new Flock(box(0.3, 1, 0.3, 0.03), red, N, candle(true), 13),
        new Flock(new THREE.CylinderGeometry(0.016, 0.016, 1, 8), kit.loose.body, N, (p, s, f) => {
          const c = wall(s.i, f.tall)
          const on = come(s.i, f.w)
          p.position.set(c.x, c.y - (1 - on) * 2, c.z)
          p.scale.set(1, (c.h + 0.75) * on, 1)
          if (f.tall && c.z > -2.6) p.scale.multiplyScalar(1 - f.team)
        }, 13),
      ]
    },
  },
}
