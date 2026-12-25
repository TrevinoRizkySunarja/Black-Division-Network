import type { Group } from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { WorldKey } from '../worlds'

const base = import.meta.env.BASE_URL
let draco: DRACOLoader | null = null
let gltf: GLTFLoader | null = null

/** The studio's object of a world, or null when there is none yet or it does not load. Never throws. */
export async function loadHero(key: WorldKey, signal: AbortSignal): Promise<Group | null> {
  try {
    const response = await fetch(`${base}worlds/${key}/hero.glb`, { signal })
    if (!response.ok) return null
    const data = await response.arrayBuffer()
    // a server without the file may answer with the page itself
    if (data.byteLength < 20 || new DataView(data).getUint32(0, true) !== 0x46546c67) return null
    draco ??= new DRACOLoader().setDecoderPath(`${base}draco/`)
    gltf ??= new GLTFLoader().setDRACOLoader(draco)
    const { scene } = await gltf.parseAsync(data, '')
    return signal.aborted ? null : scene
  } catch {
    return null
  }
}

export function closeLoader() {
  draco?.dispose()
  draco = null
  gltf = null
}
