import * as THREE from 'three'
import { WORLDS, type WorldKey } from '../worlds'
import type { SceneId } from '../film/timeline'
import type { Look } from './Compositor'

/** `deep` is the colour of the dark: the accent with most of its light taken out, never black. */
export function lookOf(accent: string, light: string, darkness = 0.17): Look {
  const a = new THREE.Color(accent)
  const hsl = { h: 0, s: 0, l: 0 }
  a.getHSL(hsl)
  return {
    accent: a,
    light: new THREE.Color(light),
    deep: new THREE.Color().setHSL(hsl.h, Math.min(0.85, hsl.s * 0.95 + 0.08), darkness),
  }
}
const CITY = lookOf('#A6CF6A', '#F3EEDF', 0.06)
const DAWN = lookOf('#F0B27A', '#F3D9B5', 0.12)
const ALL = Object.fromEntries(WORLDS.map((w) => [w.key, lookOf(w.accent, w.light, w.key === 'admin' ? 0.06 : 0.055)])) as Record<WorldKey, Look>

export const LOOKS: Record<SceneId, Look> = { ...ALL, city: CITY, dawn: DAWN, together: { ...lookOf('#A6CF6A', '#ECE9E1'), deep: new THREE.Color('#15160f') } }

/** Soft boxes in a dark room, tinted per world: this is what glass and metal reflect. */
export function studioLight(gl: THREE.WebGLRenderer, look: Look): THREE.WebGLRenderTarget {
  const room = new THREE.Scene()
  const materials: THREE.Material[] = []
  const box = new THREE.PlaneGeometry(1, 1)
  const panel = (color: THREE.Color, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const material = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(power), side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(box, material)
    mesh.scale.set(w, h, 1)
    mesh.position.set(x, y, z)
    mesh.lookAt(0, 0, 0)
    materials.push(material)
    room.add(mesh)
  }
  const white = new THREE.Color('#fff8ee').lerp(look.light, 0.45)
  const shell = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.MeshBasicMaterial({ color: look.deep.clone().multiplyScalar(0.75), side: THREE.BackSide }))
  room.add(shell)
  panel(white, 9, 4.5, 1.6, 2.5, 6, 2.5) // key, from above
  panel(white, 5, 0.8, 6, -6, 1.5, 3) // tall strip on the left
  panel(look.accent, 9, 1.2, 7, 6, 0, -2.5) // coloured edge light
  panel(look.accent, 5, 7, 2.4, 0, -5.5, 1) // colour from below
  panel(look.light, 3, 5, 3, -3, 3.5, -6)
  panel(white, 2.4, 2.4, 2.4, 1.2, 0.8, 8) // a window in front, for a clear highlight
  const pmrem = new THREE.PMREMGenerator(gl)
  const target = pmrem.fromScene(room, 0.03, 0.1, 40)
  pmrem.dispose()
  box.dispose()
  shell.geometry.dispose()
  ;(shell.material as THREE.Material).dispose()
  materials.forEach((m) => m.dispose())
  return target
}
