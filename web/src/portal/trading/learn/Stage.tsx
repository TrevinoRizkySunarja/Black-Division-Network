import { Component, Suspense, lazy, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'

export type StageProps = { play?: string; onPlay?: (key: string) => void; compact?: boolean }

/** The 3D stage lives in its own folder. Asking for it by pattern keeps this page working when it is not there. */
const found = Object.values(import.meta.glob<Record<string, unknown>>('../../../trading3d/CandleStage.tsx'))[0]
const loadStage = found && (() => found().then((m) => ({ default: (m.CandleStage ?? m.default) as ComponentType<StageProps> })))

class Catch extends Component<{ instead: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() { return this.state.broken ? this.props.instead : this.props.children }
}

/** Loads the stage when it comes near the screen, in a box that already has its size. Everything it shows is also in the text of the page. */
export function Stage({ load = loadStage, ...props }: StageProps & { load?: () => Promise<{ default: ComponentType<StageProps> }> }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  const [Scene] = useState(() => load && lazy(load))
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const watch = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) setNear(true) }, { rootMargin: '300px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [near])
  if (!Scene) return null
  return (
    <div ref={box} className="tr-stage" data-compact={props.compact || undefined}>
      <Catch instead={<p className="pt-rows pt-empty">Het 3D-beeld kan hier niet worden getoond. De uitleg op deze pagina is compleet zonder.</p>}>
        {near && <Suspense fallback={<p className="tr-help">Het 3D-beeld wordt geladen…</p>}><Scene {...props} /></Suspense>}
      </Catch>
    </div>
  )
}
