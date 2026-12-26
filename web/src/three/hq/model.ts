import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DECKS, DEPARTMENTS, MODULES, towerAngle, towerPosition } from '../layout'
import { PART } from '../materials'
import { Builder, rect } from './builder'

const base = import.meta.env.BASE_URL
let model: Promise<THREE.BufferGeometry> | null = null

/** The base from studio/base.py. Asked for once per page; several scenes share the shape. Never throws. */
export function loadBase(): Promise<THREE.BufferGeometry> {
  model ??= load().catch(() => { model = null; return buildPlainBase() })
  return model
}

async function load(): Promise<THREE.BufferGeometry> {
  const response = await fetch(`${base}base/base.glb`)
  if (!response.ok) throw new Error(String(response.status))
  const data = await response.arrayBuffer()
  // a server without the file may answer with the page itself
  if (data.byteLength < 20 || new DataView(data).getUint32(0, true) !== 0x46546c67) throw new Error('not a model')
  const draco = new DRACOLoader().setDecoderPath(`${base}draco/`)
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(draco).parseAsync(data, '')
    let mesh: THREE.Mesh | null = null
    scene.traverse((o) => { if (o instanceof THREE.Mesh) mesh = o })
    if (!mesh) throw new Error('empty model')
    return readTags((mesh as THREE.Mesh).geometry)
  } finally {
    draco.dispose()
  }
}

/** The model carries module, deck and surface as a texture coordinate, and its light as a colour (studio/base.py). */
function readTags(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { uv, color, position } = g.attributes
  const id = new Uint8Array(position.count * 4)
  const light = new Uint8Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const m = Math.floor(uv.getX(i) * 64)
    id[i * 4] = m >> 2
    id[i * 4 + 1] = m & 3
    id[i * 4 + 2] = Math.floor(uv.getY(i) * 32)
    light[i * 4] = color.getX(i) * 255
    light[i * 4 + 1] = color.getY(i) * 255
    light[i * 4 + 2] = color.getZ(i) * 255
    light[i * 4 + 3] = (color.itemSize > 3 ? color.getW(i) : 0) * 255
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', position)
  out.setAttribute('normal', g.attributes.normal)
  out.setAttribute('aId', new THREE.BufferAttribute(id, 4))
  out.setAttribute('aLight', new THREE.BufferAttribute(light, 4, true))
  out.setIndex(g.index)
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(3, 3, 1), 40)
  return out
}

/** When the model does not arrive: plain blocks on a plain deck, so every department can still be found and opened. */
export function buildPlainBase(): THREE.BufferGeometry {
  const b = new Builder()
  b.tag = [9, 0, PART.deck, 0]
  b.plate(rect(18, 13, 2).map(([x, z]): [number, number] => [x + 0.5, z + 1.8]), -0.6, 0, 0.03)
  b.tag = [9, 0, PART.steel, 0]
  b.box(0, 0, 3.7, -4.4, 3.4, 2)
  b.tag = [9, 0, PART.core, 0]
  b.box(0, 1.1, 3.1, -2.38, 0.3, 0.02)
  DEPARTMENTS.forEach(({ key }, i) => {
    const { cuts, height } = MODULES[key]
    const [x, y, z] = towerPosition(key)
    b.matrix.makeRotationY(towerAngle(key)).setPosition(x, y, z)
    for (let d = 0; d < DECKS; d++) {
      const [lo, hi] = [d ? cuts[d] : 0, cuts[d + 1] ?? height]
      b.tag = [i, d, PART.steel, 0]
      b.plate(rect(1.6 - d * 0.12, 1.5 - d * 0.12, 0.12), lo, hi - 0.03)
      b.tag = [i, d, PART.strip, 0]
      b.box(0, lo + 0.04, hi - 0.06, 0.76 - d * 0.06, 0.02, 0.012)
    }
  })
  const g = b.build()
  const count = g.attributes.position.count
  const light = new Uint8Array(count * 4)
  for (let i = 0; i < count; i++) light[i * 4] = 220
  g.setAttribute('aLight', new THREE.BufferAttribute(light, 4, true))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(1, 1, 1), 20)
  return g
}
