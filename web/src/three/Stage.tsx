import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion, supportsWebGL } from './webgl'

export { prefersReducedMotion, supportsWebGL } from './webgl'

// three.js and everything that needs it sits behind this import. Keep three out of this file.
const StageCanvas = lazy(() => import('./StageCanvas'))

type StageProps = {
  /** Scene content. Import HQScene and CameraRig from './lazy' so three.js stays in its own chunk. */
  children: ReactNode
  /** Shown without WebGL, when the 3D chunk fails to load, and when the graphics context is lost. */
  fallback: ReactNode
  className?: string
  /** Text alternative for the picture. */
  label: string
  /** Use the fallback instead of a still 3D frame under prefers-reduced-motion. */
  fallbackOnReducedMotion?: boolean
  /** A click on the canvas that hit no tower. */
  onPointerMissed?: () => void
}

/**
 * The frame around a 3D scene. It fills whatever box className gives it, so nothing shifts when the canvas
 * arrives. Rendering stops while the frame is off-screen or the tab is hidden.
 */
export function Stage({
  children, fallback, className = '', label, fallbackOnReducedMotion = false, onPointerMissed,
}: StageProps) {
  const [webgl] = useState(supportsWebGL)
  const reducedMotion = useReducedMotion()
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const active = useOnScreen(box)

  if (!webgl || failed || (reducedMotion && fallbackOnReducedMotion)) {
    return <div className={className} role="group" aria-label={label}>{fallback}</div>
  }
  return (
    <div
      ref={box}
      className={className}
      role="img"
      aria-label={label}
      style={{ overflow: 'hidden', background: 'var(--bd-void)' }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          opacity: ready ? 1 : 0,
          transition: 'opacity var(--bd-dur-reveal) var(--bd-ease-out)',
        }}
      >
        <LoadGuard onError={() => setFailed(true)}>
          <Suspense fallback={null}>
            <StageCanvas
              active={active}
              reducedMotion={reducedMotion}
              onReady={() => setReady(true)}
              onLost={() => setFailed(true)}
              onPointerMissed={onPointerMissed}
            >
              {children}
            </StageCanvas>
          </Suspense>
        </LoadGuard>
      </div>
    </div>
  )
}

class LoadGuard extends Component<{ onError: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.broken ? null : this.props.children
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

/** On screen (with a small margin, so it is running before it scrolls in) and in a visible tab. */
function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(true)
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: '10% 0px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])
  return seen && visible
}
