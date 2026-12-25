import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { WorldKey } from '../worlds'
import type { Kit, MaterialName } from './kit'

/**
 * Procedural hero objects, for as long as /worlds/<key>/hero.glb is not there or does not load. They follow the
 * contract of the studio: a `hero` node, `open_1` to `open_4`, everything inside a sphere of radius 1.
 */
type Node = THREE.Object3D
const V = (x: number, y: number) => new THREE.Vector2(x, y)

function build(kit: Kit) {
  const root = new THREE.Group()
  const hero = new THREE.Group()
  hero.name = 'hero'
  root.add(hero)
  const mesh = (geometry: THREE.BufferGeometry, material: MaterialName, at: [number, number, number] = [0, 0, 0], turn: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geometry, kit[material])
    m.position.set(...at)
    m.rotation.set(...turn)
    return m
  }
  return {
    root, mesh,
    fixed: (...parts: Node[]) => hero.add(...parts),
    open: (n: 1 | 2 | 3 | 4, at: [number, number, number], ...parts: Node[]) => {
      const g = new THREE.Group()
      g.name = `open_${n}`
      g.position.set(...at)
      g.add(...parts)
      root.add(g)
    },
  }
}

const slab = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, d * 0.49))

const MAKERS: Record<WorldKey, (kit: Kit) => THREE.Group> = {
  chatbots(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const s = new THREE.Shape()
    const [w, h, r] = [0.86, 0.58, 0.42]
    s.moveTo(-w + r, h).lineTo(w - r, h).quadraticCurveTo(w, h, w, h - r).lineTo(w, -h + r + 0.1)
    s.quadraticCurveTo(w, -h + 0.1, w - r, -h + 0.1).lineTo(-0.1, -h + 0.1).lineTo(-0.52, -0.86).lineTo(-0.44, -h + 0.1)
    s.quadraticCurveTo(-w, -h + 0.1, -w, -h + r + 0.05).lineTo(-w, h - r).quadraticCurveTo(-w, h, -w + r, h)
    const shell = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.13, bevelSegments: 10, curveSegments: 24 })
    shell.translate(0, 0.08, -0.1).scale(0.92, 0.92, 1)
    fixed(mesh(shell, 'glass'))
    const dot = new THREE.SphereGeometry(0.13, 32, 20)
    open(1, [-0.4, 0.1, 0], mesh(dot, 'light'), mesh(new THREE.TorusGeometry(0.19, 0.018, 12, 48), 'accent'))
    open(2, [0, 0.12, 0.02], mesh(dot, 'light'), mesh(new THREE.TorusGeometry(0.19, 0.018, 12, 48), 'accent'))
    open(3, [0.4, 0.1, 0], mesh(dot, 'light'), mesh(new THREE.TorusGeometry(0.19, 0.018, 12, 48), 'accent'))
    return root
  },
  software(kit) {
    const { root, mesh, fixed, open } = build(kit)
    fixed(mesh(slab(1.5, 0.98, 0.07, 0.03), 'body', [0.1, 0.12, -0.12]), mesh(slab(0.5, 0.96, 0.09, 0.04), 'body', [-0.62, -0.16, 0.24]))
    open(1, [0.1, 0.12, -0.04], mesh(slab(1.4, 0.88, 0.02, 0.01), 'accent'),
      mesh(slab(0.6, 0.12, 0.03, 0.01), 'light', [-0.3, 0.26, 0.02]), mesh(slab(1.1, 0.05, 0.03, 0.01), 'body', [-0.05, 0.08, 0.02]), mesh(slab(0.9, 0.05, 0.03, 0.01), 'body', [-0.15, -0.04, 0.02]))
    open(2, [-0.62, -0.16, 0.31], mesh(slab(0.44, 0.88, 0.02, 0.01), 'accent'), mesh(slab(0.32, 0.2, 0.03, 0.01), 'light', [0, 0.24, 0.02]))
    open(3, [0.42, -0.14, 0.16], mesh(slab(0.5, 0.32, 0.04, 0.02), 'glass'), mesh(slab(0.32, 0.05, 0.03, 0.01), 'light', [0, 0.04, 0.03]))
    open(4, [0.1, 0.12, -0.24], mesh(slab(1.3, 0.8, 0.03, 0.02), 'body'), ...[-0.4, 0, 0.4].map((x) => mesh(slab(0.26, 0.26, 0.05, 0.02), 'accent', [x, 0.1, -0.03])))
    return root
  },
  growth(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const lens = new THREE.SphereGeometry(0.6, 48, 32).scale(1, 1, 0.3)
    fixed(mesh(lens, 'glass'))
    const ring = (r: number, w: number, d: number) => new THREE.LatheGeometry([V(r - w, -d), V(r, -d), V(r + 0.02, -d * 0.6), V(r + 0.02, d * 0.6), V(r, d), V(r - w, d), V(r - w, -d)], 72).rotateX(Math.PI / 2)
    open(1, [0, 0, 0.3], mesh(ring(0.78, 0.12, 0.09), 'body'), mesh(ring(0.8, 0.02, 0.02), 'light'))
    open(2, [0, 0, 0.06], mesh(ring(0.92, 0.2, 0.08), 'body'))
    open(3, [0, 0, -0.16], mesh(ring(0.82, 0.14, 0.09), 'accent'))
    open(4, [0, 0, -0.42], mesh(ring(0.72, 0.1, 0.12), 'body'))
    const teeth = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2
      return mesh(slab(0.05, 0.05, 0.13, 0.01), 'body', [Math.cos(a) * 0.945, Math.sin(a) * 0.945, 0.06], [0, 0, a])
    })
    root.getObjectByName('open_2')!.add(...teeth.map((t) => { t.position.z = 0; return t }))
    return root
  },
  admin(kit) {
    const { root, mesh, fixed, open } = build(kit)
    fixed(
      mesh(slab(1.5, 0.07, 1.06, 0.03), 'body', [0, -0.74, 0]),
      mesh(slab(0.07, 1.42, 0.9, 0.03), 'body', [-0.76, 0, 0]), mesh(slab(0.07, 1.42, 0.9, 0.03), 'body', [0.76, 0, 0]),
      mesh(slab(1.59, 0.07, 0.9, 0.03), 'body', [0, 0.72, 0]), mesh(slab(1.44, 0.02, 0.02, 0.01), 'light', [0, 0.67, 0.44]),
    )
    ;([1, 2, 3, 4] as const).forEach((n) => {
      const y = -0.62 + (n - 1) * 0.2
      open(n, [0, y, 0], ...Array.from({ length: 5 }, (_, i) => mesh(slab(1.16, 0.022, 0.82, 0.008), i === 2 ? 'accent' : 'light', [0, i * 0.036, 0], [0, (i % 2 ? 1 : -1) * 0.004, 0])))
    })
    root.traverse((o) => { if (o instanceof THREE.Mesh && o.material === kit.light && o.parent?.name.startsWith('open')) o.material = kit.accent })
    return root
  },
  ads(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const along = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2)
    const horn = along(new THREE.LatheGeometry([V(0.16, -0.3), V(0.2, 0), V(0.3, 0.32), V(0.48, 0.6), V(0.7, 0.8), V(0.72, 0.83), V(0.68, 0.83), V(0.45, 0.62), V(0.26, 0.32), V(0.15, 0)], 72))
    fixed(mesh(horn, 'accent'), mesh(along(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 48)), 'body', [-0.44, 0, 0]), mesh(slab(0.12, 0.46, 0.14, 0.05), 'body', [-0.34, -0.38, 0], [0, 0, 0.2]))
    open(1, [0.62, 0, 0], mesh(along(new THREE.CylinderGeometry(0.44, 0.3, 0.06, 48)), 'light'))
    open(2, [0.86, 0, 0], mesh(new THREE.TorusGeometry(0.71, 0.035, 14, 90).rotateY(Math.PI / 2), 'body'))
    open(3, [-0.68, 0, 0], mesh(along(new THREE.CylinderGeometry(0.21, 0.17, 0.14, 48)), 'body'), mesh(new THREE.TorusGeometry(0.19, 0.012, 10, 48).rotateY(Math.PI / 2), 'light', [-0.07, 0, 0]))
    return root
  },
  faceless(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const bust = new THREE.LatheGeometry([V(0, 0.86), V(0.16, 0.84), V(0.3, 0.74), V(0.38, 0.56), V(0.38, 0.36), V(0.32, 0.16), V(0.2, 0.02), V(0.16, -0.1), V(0.17, -0.24), V(0.3, -0.34), V(0.56, -0.44), V(0.66, -0.6), V(0.66, -0.86), V(0, -0.86)].reverse(), 72)
    bust.scale(1, 1, 0.86)
    fixed(mesh(bust, 'body'))
    ;([1, 2, 3, 4] as const).forEach((n) => {
      const a = (n - 1) * (Math.PI / 2) + Math.PI / 4
      const arc = new THREE.TorusGeometry(0.93, 0.035, 14, 40, Math.PI / 2 - 0.08).rotateZ(-Math.PI / 4 + 0.04)
      const g = mesh(arc, 'light', [-Math.cos(0) * 0.93, 0, 0])
      const holder = new THREE.Group()
      holder.add(g)
      holder.rotation.z = a
      open(n, [Math.cos(a) * 0.93, Math.sin(a) * 0.93 + 0.04, -0.3], holder)
    })
    return root
  },
  data(kit) {
    const { root, mesh, fixed, open } = build(kit)
    fixed(mesh(new THREE.CylinderGeometry(0.96, 0.9, 0.06, 72), 'body', [0, -0.56, 0]))
    const bar = (h: number) => slab(0.13, h, 0.13, 0.02)
    ;([[1, -1, -1], [2, 1, -1], [3, -1, 1], [4, 1, 1]] as const).forEach(([n, sx, sz]) => {
      const parts: Node[] = []
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 4; k++) {
          const x = sx * (0.09 + i * 0.18)
          const z = sz * (0.09 + k * 0.18)
          if (Math.hypot(x, z) > 0.86) continue
          const h = 0.12 + 1.15 * Math.exp(-((x - 0.2) ** 2 + (z + 0.1) ** 2) * 3.2) + 0.32 * Math.abs(Math.sin(x * 7 + z * 5))
          parts.push(mesh(bar(h), h > 1.05 ? 'light' : h > 0.62 ? 'accent' : 'body', [x - sx * 0.36, h / 2 - 0.53, z - sz * 0.36]))
        }
      }
      open(n, [sx * 0.36, 0, sz * 0.36], ...parts)
    })
    return root
  },
  books(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const page = (bend: number, dir: number) => {
      const g = new THREE.PlaneGeometry(0.82, 1.14, 24, 1)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const t = (p.getX(i) + 0.41) / 0.82
        p.setXYZ(i, dir * t * 0.82 * Math.cos(bend * 0.4), p.getY(i), Math.sin(t * Math.PI) * 0.12 + t * bend * 0.4)
      }
      g.computeVertexNormals()
      return g
    }
    kit.accent.side = THREE.DoubleSide
    fixed(mesh(slab(0.88, 1.24, 0.05, 0.02), 'body', [-0.44, 0, -0.06], [0, 0.12, 0]), mesh(slab(0.88, 1.24, 0.05, 0.02), 'body', [0.44, 0, -0.06], [0, -0.12, 0]), mesh(slab(0.1, 1.24, 0.08, 0.03), 'accent', [0, 0, -0.08]))
    ;([1, 2, 3, 4] as const).forEach((n) => open(n, [0, 0, n * 0.012], mesh(page(0.3 + n * 0.32, n % 2 ? 1 : -1), 'accent')))
    return root
  },
  trading(kit) {
    const { root, mesh, fixed, open } = build(kit)
    const rows = [[-0.72, -0.3, 0.34], [-0.48, -0.12, 0.5], [-0.24, -0.3, 0.3], [0, 0.02, 0.52], [0.24, 0.24, 0.4], [0.48, 0.12, 0.3], [0.72, 0.42, 0.56]]
    const candle = (i: number) => {
      const [, , h] = rows[i]
      const down = i === 2 || i === 5
      return [mesh(slab(0.17, h, 0.17, 0.02), down ? 'light' : 'accent'), mesh(new THREE.CylinderGeometry(0.012, 0.012, h + 0.34, 8), 'body')]
    }
    ;[0, 3, 6].forEach((i) => { const g = new THREE.Group(); g.position.set(rows[i][0], rows[i][1], 0); g.add(...candle(i)); fixed(g) })
    ;([[1, 1], [2, 2], [3, 4], [4, 5]] as const).forEach(([n, i]) => open(n, [rows[i][0], rows[i][1], 0], ...candle(i)))
    return root
  },
}

export const standIn = (key: WorldKey, kit: Kit): THREE.Group => MAKERS[key](kit)
