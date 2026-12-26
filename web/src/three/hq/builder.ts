import * as THREE from 'three'

/** A convex outline in plan, as [x, z] points. */
export type Outline = [number, number][]
type Vec3 = [number, number, number]

/**
 * Collects flat-shaded quads into one buffer. Everything solid in the scene is built with it, so a whole group of
 * things is one mesh and one draw call. `id` (vec4) and `uvh` (vec3) carry what the shaders need per part.
 */
export class Builder {
  private pos: number[] = []
  private nor: number[] = []
  private id: number[] = []
  private uvh: number[] = []
  private index: number[] = []
  /** written to every vertex: module, deck, part, seed */
  tag: [number, number, number, number] = [0, 0, 0, 0]
  /** 0..1 height within the building, for effects that climb */
  level = 0
  /** applied to every point */
  matrix = new THREE.Matrix4()
  private v = new THREE.Vector3()

  /** Points in either winding; the face is turned towards `n`. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    const base = this.pos.length / 3
    const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    ;[a, b, c, d].forEach((p, i) => {
      this.v.set(...p).applyMatrix4(this.matrix)
      this.pos.push(this.v.x, this.v.y, this.v.z)
      this.v.set(...n).transformDirection(this.matrix)
      this.nor.push(this.v.x, this.v.y, this.v.z)
      this.id.push(...this.tag)
      this.uvh.push(uv[i][0], uv[i][1], this.level)
    })
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const dot =
      (e1[1] * e2[2] - e1[2] * e2[1]) * n[0]
      + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1]
      + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2]
    if (dot >= 0) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    else this.index.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }

  /** Vertical (or tapering) walls from outline `lo` at y0 to outline `hi` at y1. */
  walls(lo: Outline, y0: number, y1: number, hi: Outline = lo) {
    let run = 0
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length
      const [ax, az] = lo[i]
      const [bx, bz] = lo[j]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 1e-5) continue
      const n: Vec3 = [(bz - az) / len, 0, -(bx - ax) / len]
      // lean the normal with the slope, so bevels catch the light
      const out = (hi[i][0] - ax) * n[0] + (hi[i][1] - az) * n[2]
      const dy = y1 - y0
      const l = Math.hypot(dy, out)
      const nn: Vec3 = [(n[0] * dy) / l, -out / l, (n[2] * dy) / l]
      this.quad([ax, y0, az], [bx, y0, bz], [hi[j][0], y1, hi[j][1]], [hi[i][0], y1, hi[i][1]], nn, run, run + len)
      run += len
    }
  }

  /** A flat lid, facing up or down. */
  lid(o: Outline, y: number, up = true) {
    const n: Vec3 = [0, up ? 1 : -1, 0]
    for (let i = 1; i < o.length - 1; i += 2) {
      const k = Math.min(i + 2, o.length - 1)
      this.quad([o[0][0], y, o[0][1]], [o[i][0], y, o[i][1]], [o[i + 1][0], y, o[i + 1][1]], [o[k][0], y, o[k][1]], n)
    }
  }

  /** The band between two outlines with the same number of points, at one height. */
  ring(inner: Outline, outer: Outline, y: number, up = true) {
    const n: Vec3 = [0, up ? 1 : -1, 0]
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length
      this.quad(
        [inner[i][0], y, inner[i][1]], [inner[j][0], y, inner[j][1]],
        [outer[j][0], y, outer[j][1]], [outer[i][0], y, outer[i][1]], n,
      )
    }
  }

  /** A solid plate with a small bevel along its top edge. */
  plate(o: Outline, y0: number, y1: number, bevel = 0.012, bottom = true) {
    const top = inset(o, bevel)
    this.walls(o, y0, y1 - bevel)
    this.walls(o, y1 - bevel, y1, top)
    this.lid(top, y1)
    if (bottom) this.lid(o, y0, false)
  }

  /** A box by centre and half sizes, optionally turned around the vertical axis. */
  box(cx: number, y0: number, y1: number, cz: number, hw: number, hd: number, angle = 0, bottom = false) {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const at = (x: number, z: number): [number, number] => [cx + x * c + z * s, cz - x * s + z * c]
    const o: Outline = [at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)]
    this.walls(o, y0, y1)
    this.lid(o, y1)
    if (bottom) this.lid(o, y0, false)
  }

  get triangles() {
    return this.index.length / 3
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('aId', new THREE.Float32BufferAttribute(this.id, 4))
    g.setAttribute('aUvh', new THREE.Float32BufferAttribute(this.uvh, 3))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

/* ---- outlines: counter-clockwise in [x, z], so walls() finds the outside ---- */

export function rect(w: number, d: number, chamfer = 0): Outline {
  const x = w / 2
  const z = d / 2
  const c = chamfer
  if (!c) return [[-x, -z], [x, -z], [x, z], [-x, z]]
  return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]]
}

export function ngon(n: number, r: number, phase = 0): Outline {
  return Array.from({ length: n }, (_, i): [number, number] => {
    const a = phase + (i / n) * Math.PI * 2
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
}

export const turn = (o: Outline, a: number): Outline =>
  o.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)])
export const shift = (o: Outline, dx: number, dz: number): Outline => o.map(([x, z]) => [x + dx, z + dz])
export const scale = (o: Outline, s: number): Outline => o.map(([x, z]) => [x * s, z * s])

/** Move every edge of a convex outline inwards by d (outwards when d is negative). */
export function inset(o: Outline, d: number): Outline {
  const n = o.length
  return o.map((p, i) => {
    const prev = o[(i + n - 1) % n]
    const next = o[(i + 1) % n]
    const e1 = unit(p[0] - prev[0], p[1] - prev[1])
    const e2 = unit(next[0] - p[0], next[1] - p[1])
    // inward normals
    const n1 = [-e1[1], e1[0]]
    const n2 = [-e2[1], e2[0]]
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
    return [p[0] + ((n1[0] + n2[0]) / k) * d, p[1] + ((n1[1] + n2[1]) / k) * d]
  })
}

/** The middle of a convex outline, and the radius of the circle around it that still fits inside. */
export function middle(o: Outline): { x: number; z: number; r: number } {
  let area = 0
  let x = 0
  let z = 0
  o.forEach((p, i) => {
    const q = o[(i + 1) % o.length]
    const cross = p[0] * q[1] - q[0] * p[1]
    area += cross
    x += (p[0] + q[0]) * cross
    z += (p[1] + q[1]) * cross
  })
  x /= 3 * area
  z /= 3 * area
  let r = Infinity
  o.forEach((p, i) => {
    const q = o[(i + 1) % o.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (len > 1e-5) r = Math.min(r, Math.abs((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / len)
  })
  return { x, z, r }
}

/** Cut a convex outline with a line: keep the points where x*nx + z*nz <= c. */
export function clip(o: Outline, nx: number, nz: number, c: number): Outline {
  const out: Outline = []
  o.forEach((p, i) => {
    const q = o[(i + 1) % o.length]
    const dp = p[0] * nx + p[1] * nz - c
    const dq = q[0] * nx + q[1] * nz - c
    if (dp <= 0) out.push(p)
    if (dp * dq < 0) {
      const t = dp / (dp - dq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  })
  return out
}

function unit(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y) || 1
  return [x / l, y / l]
}
