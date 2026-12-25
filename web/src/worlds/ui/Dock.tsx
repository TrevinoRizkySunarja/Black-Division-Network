import { useRef, type CSSProperties } from 'react'
import { WORLDS } from '../worlds'

type Props = {
  /** -1 before the worlds, 9 after them */
  current: number
  onGo: (index: number) => void
}
const hue = (i: number) => ({ '--a': WORLDS[i]?.accent }) as CSSProperties

/** Nine coloured lights and the name of the world you are in. On a phone: back, name (opens the list), on. */
export function Dock({ current, onGo }: Props) {
  const list = useRef<HTMLDialogElement>(null)
  const here = WORLDS[current]
  const step = (by: number) => onGo(Math.max(-1, Math.min(WORLDS.length, current + by)))
  return (
    <nav aria-label="Werelden" className="w-dock" style={hue(current)} data-idle={here ? undefined : ''}>
      <ol className="w-dock-dots">
        {WORLDS.map((w, i) => (
          <li key={w.key} style={hue(i)}>
            <a
              href={`#${w.key}`}
              aria-current={i === current || undefined}
              onClick={(e) => { e.preventDefault(); onGo(i) }}
            >
              <span className="sr-only">{w.name}</span>
              <i aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
      <p className="w-dock-name" aria-live="polite">{here?.name ?? (current < 0 ? 'Negen werelden' : 'Eén team')}</p>

      <div className="w-dock-small">
        <button type="button" aria-label="Vorige" disabled={current < 0} onClick={() => step(-1)}><Arrow turn={180} /></button>
        <button type="button" className="w-dock-open" aria-haspopup="dialog" onClick={() => list.current?.showModal?.()}>
          <span className="sr-only">Kies een wereld. Nu: </span>
          <span>{here?.name ?? (current < 0 ? 'Negen werelden' : 'Eén team')}</span>
          <span className="w-dock-line" aria-hidden="true">{WORLDS.map((w, i) => <i key={w.key} style={hue(i)} data-on={i === current || undefined} />)}</span>
        </button>
        <button type="button" aria-label="Volgende" disabled={current >= WORLDS.length} onClick={() => step(1)}><Arrow turn={0} /></button>
      </div>
      <dialog ref={list} aria-label="Kies een wereld" className="w-dock-list" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
        <ol>
          {WORLDS.map((w, i) => (
            <li key={w.key} style={hue(i)}>
              <button type="button" aria-current={i === current || undefined} onClick={() => { list.current?.close(); onGo(i) }}>
                <i aria-hidden="true" />{w.name}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="w-dock-close" onClick={() => list.current?.close()}>Sluiten</button>
      </dialog>
    </nav>
  )
}

const Arrow = ({ turn }: { turn: number }) => (
  <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ rotate: `${turn}deg` }}><path d="m7.5 4 6 6-6 6" /></svg>
)
