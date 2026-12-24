import * as THREE from 'three'

/**
 * The 3D palette. Values are copied from design-system/black-division/MASTER.md, "3D materials".
 * Change them there first. `glow` is the emissive (or basic-colour) intensity; above 1.0 a part blooms.
 */
export const MAT = {
  slab: { color: '#161513', roughness: 0.9, metalness: 0.05 },
  slabEdge: { color: '#22211D', roughness: 0.6, metalness: 0.3 },
  engraving: { color: '#2E2C27', roughness: 0.8, metalness: 0.1, emissive: '#A6CF6A', glow: 0.12 },
  kennisbank: { color: '#2E2C27', emissive: '#ECE9E1', glow: 0.35 },
  coreShell: { color: '#1C1B18', roughness: 0.3, metalness: 0.7 },
  coreColumn: { color: '#2A2925', emissive: '#F3EEDF', glow: 2.0 },
  towerBody: { color: '#1E1D1A', roughness: 0.72, metalness: 0.2 },
  towerFin: { color: '#2A2925', roughness: 0.5, metalness: 0.45 },
  towerCap: { color: '#26241F', roughness: 0.55, metalness: 0.35 },
  floorLight: { emissive: '#D9D2C0', glow: 0.5 },
  trim: { color: '#A6CF6A', hover: 1.6, focus: 2.2 },
  pending: { color: '#DDA23C', low: 1.6, high: 3.0 },
  haloRing: { color: '#24231F', roughness: 0.4, metalness: 0.6 },
  toolNode: { color: '#2A2925', roughness: 0.45, metalness: 0.5, emissive: '#E9E2D2', glow: 1.6 },
  conduit: { color: '#1F1E1B', roughness: 0.35, metalness: 0.6 },
  conduitLine: { color: '#A6CF6A', idle: 0.3, flow: 1.6, pulse: 2.6 },
  particle: { color: '#C2E08F', glow: 2.2, opacity: 0.9 },
  city: { color: '#D9CDB0', night: 1.2, dawn: 0.4 },
  rain: { color: '#8A867C', night: 0.1, dawn: 0.04 },
} as const

/** Lamps run at 2.0 instead of the 3.0 in MASTER.md: brighter than that, green clips to mint and reads as neon. */
export const STATUS = {
  running: { color: '#5CBF8E', strip: 2.0 },
  ready: { color: '#BEB9AE', strip: 1.2 },
  needs_tool: { color: '#DDA23C', strip: 2.0 },
  off: { color: '#5F5B53', strip: 0.6 },
} as const

export const FOG = {
  night: { color: '#0E0E0C', density: 0.035 },
  dawn: { color: '#3B342D', density: 0.025 },
} as const

export const SKY = {
  night: { zenith: '#050505', middle: '#0B0B0A', horizon: '#191814' },
  dawn: { zenith: '#1B2230', middle: '#4A4038', horizon: '#C08558' },
} as const

export const LIGHT = {
  night: {
    sky: '#2B2A26', ground: '#0B0B0A', hemi: 0.5,
    // 0.8 in MASTER.md; lifted so the opening shot still reads on a phone outdoors
    key: '#B9C0C6', keyPower: 1.05, keyFrom: [-8, 14, 6],
    rim: '#ECE9E1', rimPower: 0.35,
  },
  dawn: {
    sky: '#5A5852', ground: '#2A241E', hemi: 0.7,
    key: '#F0B27A', keyPower: 1.6, keyFrom: [12, 3, -4],
    rim: '#F3D9B5', rimPower: 0.5,
  },
  core: { color: '#F3EEDF', power: 6, distance: 10, decay: 2 },
} as const

/** Layer 1 is what the wet floor mirrors. REFLECT_MASK puts an object on the normal layer and on that one. */
export const REFLECT_LAYER = 1
export const REFLECT_MASK = 0b11

export const color = (hex: string) => new THREE.Color(hex)
/** An unlit colour above 1.0, in linear space, for parts that glow. */
export const glow = (hex: string, intensity: number) => new THREE.Color(hex).multiplyScalar(intensity)
