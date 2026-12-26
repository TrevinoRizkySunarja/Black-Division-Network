import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { StageContext } from './stageContext'
import { Effects } from './post/Effects'
import { restoreSize } from './post/ownSize'

type Props = {
  children: ReactNode
  active: boolean
  reducedMotion: boolean
  onReady: () => void
  onLost: () => void
  onPointerMissed?: () => void
}

/** The lazy half of Stage: everything here may import three.js. */
export default function StageCanvas({ children, active, reducedMotion, onReady, onLost, onPointerMissed }: Props) {
  const info = useMemo(() => ({ active, reducedMotion }), [active, reducedMotion])
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? 'demand' : 'never'}
      shadows="percentage"
      gl={{ antialias: false, stencil: false, alpha: false, powerPreference: 'high-performance' }}
      camera={{ near: 0.5, far: 240, fov: 34, position: [4.4, 11.6, 21.4] }}
      resize={{ scroll: false, debounce: { scroll: 0, resize: 60 } }}
      onPointerMissed={onPointerMissed}
      // asking for the log of a shader waits until it is made
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV }}
      aria-hidden="true"
    >
      <StageContext value={info}>
        <Lifecycle active={active} onReady={onReady} onLost={onLost} />
        {children}
        <Effects />
      </StageContext>
    </Canvas>
  )
}

function Lifecycle({ active, onReady, onLost }: { active: boolean; onReady: () => void; onLost: () => void }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const frames = useRef(0)

  // first of all, before the camera and the composer read the size
  useFrame(({ gl, size }) => restoreSize(gl, size), -10)

  useEffect(() => {
    if (active) invalidate()
  }, [active, invalidate])

  // The first frames compile shaders; reveal the canvas once a full picture is there.
  useFrame(() => {
    if (frames.current > 2) return
    frames.current += 1
    if (frames.current === 3) onReady()
    else invalidate()
  })

  useEffect(() => {
    const canvas = gl.domElement
    let timer = 0
    const lost = () => { timer = window.setTimeout(onLost, 2000) }
    const restored = () => { window.clearTimeout(timer); invalidate() }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      window.clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [gl, invalidate, onLost])
  return null
}
