import * as THREE from 'three'
import { CORE_HEIGHT, HALO_CENTRE, TOOLS, toolPosition } from '../layout'
import type { Builder } from './builder'

/** The cables from each receiver in the ring to the mast, and down along it into the roof of the command post. */
export const CONDUITS: THREE.CatmullRomCurve3[] = TOOLS.map(({ key }, i) => {
  const [x, y, z] = toolPosition(key)
  const [cx, cz] = HALO_CENTRE
  const at = (r: number, h: number) => new THREE.Vector3(cx + (x - cx) * r, h, cz + (z - cz) * r)
  const low = 0.3 + 0.02 * i
  return new THREE.CatmullRomCurve3([
    at(0.9, y), at(0.55, y - 0.2), at(0.22, y - 0.34), at(0.2, y - 1), at(low, CORE_HEIGHT + 0.5), at(low + 0.1, CORE_HEIGHT + 0.05),
  ])
})

/** A tube along a curve. aUvh.y runs from 0 to 1 along it. */
export function sweep(b: Builder, curve: THREE.Curve<THREE.Vector3>, radius: number, sides: number, steps: number, raise = 0) {
  const up = new THREE.Vector3(0, 1, 0)
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const p = curve.getPoint(t)
    const tangent = curve.getTangent(t)
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize()
    const over = new THREE.Vector3().crossVectors(side, tangent).normalize()
    p.addScaledVector(over, raise)
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a))
      return { p: p.clone().addScaledVector(n, radius), n }
    })
  })
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides
      const n = rings[i][k].n.clone().add(rings[i][j].n).normalize()
      b.quad(
        rings[i][k].p.toArray(), rings[i][j].p.toArray(), rings[i + 1][j].p.toArray(), rings[i + 1][k].p.toArray(),
        n.toArray(), k / sides, (k + 1) / sides, i / steps, (i + 1) / steps,
      )
    }
  }
}
