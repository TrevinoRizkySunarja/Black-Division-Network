import type { CSSProperties, ReactNode } from 'react'
import { useHref, useNavigate } from 'react-router'
import { cut, isPlainClick } from './motion'

/** A link to another page of the app, with the page transition. */
export function PageLink({ to, className, style, children }: { to: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const href = useHref(to)
  const navigate = useNavigate()
  return (
    <a
      href={href}
      className={className}
      style={style}
      onClick={(e) => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        cut(() => {
          const arrived = nextRender()
          navigate(to)
          return arrived
        })
      }}
    >
      {children}
    </a>
  )
}

/** The router renders a little later; the new picture may only be taken when the page is there. */
function nextRender(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect()
      window.clearTimeout(limit)
      resolve()
    }
    const observer = new MutationObserver(done)
    const limit = window.setTimeout(done, 400)
    observer.observe(document.getElementById('root') ?? document.body, { childList: true })
  })
}
