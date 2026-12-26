import * as THREE from 'three'

/**
 * The 3D palette of the base. `glow` is the emissive (or basic-colour) intensity; above 1.0 a part blooms.
 * One cold key light, a few warm lamps, and colour only where a light is.
 */
export const MAT = {
  coreColumn: { emissive: '#F3EEDF', glow: 2.4 },
  floorLight: { emissive: '#F2C48A', glow: 0.8 },
  trim: { color: '#A6CF6A', hover: 1.3, focus: 1.9 },
  pending: { color: '#DDA23C', low: 1.6, high: 3.0 },
  haloRing: { color: '#24272A', roughness: 0.45, metalness: 0.6 },
  toolNode: { emissive: '#E9E2D2', glow: 1.6 },
  conduitLine: { color: '#A6CF6A', idle: 0.12, flow: 1.3, pulse: 2.6 },
  particle: { color: '#C2E08F', glow: 1.8, opacity: 0.8 },
  lamp: { color: '#FFC08A', glow: 5 },
  basin: { color: '#58D6C4', glow: 2.2 },
  coast: { color: '#FFC98F' },
  optic: { color: '#B9F08A', glow: 1.7 },
  beacon: { color: '#FF6A3C', glow: 3 },
  pad: { color: '#8FE0D2', glow: 1.7 },
} as const

/** Surfaces of the model, in the order of studio/base_kit.py. The shader looks them up by number. */
export const PART = {
  rock: 0, concrete: 1, steel: 2, metal: 3, hull: 4, canvas: 5, cloth: 6, glass: 7, strip: 8, trim: 9, collar: 10,
  lamp: 11, pad: 12, optic: 13, core: 14, line: 15, beacon: 16, deck: 17, inlight: 18, tarp: 19, grate: 20, mark: 21,
  floor: 22, slit: 23, basin: 24,
} as const
export const PARTS = 25

/** [colour, roughness, metalness] of each surface that is not a light. */
export const SURFACE: Partial<Record<keyof typeof PART, [string, number, number]>> = {
  rock: ['#33363A', 0.86, 0],
  concrete: ['#4A4C4D', 0.82, 0],
  steel: ['#2C3236', 0.5, 0.35],
  metal: ['#383C3F', 0.42, 0.75],
  hull: ['#0C0E10', 0.3, 0.15],
  canvas: ['#7A7363', 0.9, 0],
  cloth: ['#17191B', 0.92, 0],
  deck: ['#3E4143', 0.8, 0],
  tarp: ['#3B4136', 0.75, 0],
  grate: ['#25282A', 0.55, 0.6],
  mark: ['#8F948C', 0.8, 0],
  floor: ['#2F3335', 0.6, 0.3],
}

/** Ceilings of the light that is baked into the corners of the model (studio/base.py, main). */
export const BAKED = { lamps: 3, strips: 1.5, core: 3 } as const

/** Lamps run at 2.0: brighter than that, green clips to mint and reads as neon. */
export const STATUS = {
  running: { color: '#5CBF8E', strip: 2.0 },
  ready: { color: '#BEB9AE', strip: 1.2 },
  needs_tool: { color: '#DDA23C', strip: 2.0 },
  off: { color: '#5F5B53', strip: 0.6 },
} as const

export const SKY = {
  night: { zenith: '#020305', middle: '#060A0F', horizon: '#101A22' },
  dawn: { zenith: '#0A131D', middle: '#2C4557', horizon: '#5C7C90' },
} as const

/** Air: `density` is for the far distance in the materials, `low` for the layer over the water (Fog.tsx). */
export const FOG = {
  night: { color: '#0A1218', density: 0.012, low: 0.2 },
  dawn: { color: '#233646', density: 0.008, low: 0.1 },
} as const

export const LIGHT = {
  night: {
    sky: '#1C2A36', ground: '#07090A', hemi: 1.25,
    key: '#A9C6DE', keyPower: 24, keyFrom: [-12, 9.5, -5],
    rim: '#8FB4CF',
  },
  dawn: {
    sky: '#3D566A', ground: '#06080A', hemi: 0.8,
    key: '#C3D5E4', keyPower: 30, keyFrom: [-16, 3.0, -2.6],
    rim: '#A3C1D4',
  },
} as const

/** Layer 1 is what the water and the wet deck mirror. REFLECT_MASK puts an object on the normal layer and on that one. */
export const REFLECT_LAYER = 1
export const REFLECT_MASK = 0b11

export const color = (hex: string) => new THREE.Color(hex)
/** An unlit colour above 1.0, in linear space, for parts that glow. */
export const glow = (hex: string, intensity: number) => new THREE.Color(hex).multiplyScalar(intensity)
