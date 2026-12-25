import { Canvas } from '@react-three/fiber'
import type { Film } from '../film/store'
import { Director } from './Director'

/** The lazy half of the film: everything in this folder may import three.js. The page drives every frame itself. */
export default function WorldsCanvas({ film, onReady, onLost }: { film: Film; onReady: () => void; onLost: () => void }) {
  return (
    <Canvas
      frameloop="never"
      shadows="percentage"
      flat
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV && window.location.search.includes('shaders') }}
      gl={{ antialias: false, stencil: false, alpha: false, depth: false, powerPreference: 'high-performance' }}
      resize={{ scroll: false, debounce: { scroll: 0, resize: 80 } }}
      aria-hidden="true"
    >
      <Director film={film} onReady={onReady} onLost={onLost} />
    </Canvas>
  )
}
