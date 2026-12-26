import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { useHref, useNavigate } from 'react-router'
import { enterWorld, prepare } from '../worlds/ui/passage'
import { isWorldKey } from '../worlds/worlds'
import { cut, isPlainClick } from './motion'

type Props = {
  to: string
  className?: string
  style?: CSSProperties
  /** id of the element with the name of the world, when that is not in the link itself */
  titleId?: string
  children: ReactNode
}

/** A link to another page of the app, with the transition that belongs to it. */
export function PageLink({ to, className, style, titleId, children }: Props) {
  const href = useHref(to)
  const navigate = useNavigate()
  const key = to.startsWith('/diensten/') ? to.slice('/diensten/'.length) : ''
  const world = isWorldKey(key) ? key : null

  function go(e: MouseEvent<HTMLAnchorElement>) {
    if (!isPlainClick(e)) return
    e.preventDefault()
    if (world) {
      const link = e.currentTarget
      const door = link.querySelector('.wp-scene')
      const name = titleId ? document.getElementById(titleId) : link.querySelector('.bd-display') ?? (link.closest('.site-menu-worlds') ? link : null)
      void enterWorld(world, { door, title: name }, () => navigate(to))
      return
    }
    cut(() => {
      const arrived = nextRender()
      navigate(to)
      return arrived
    })
  }
  // the page is fetched when somebody is about to go there
  const soon = world ? () => prepare(world) : undefined
  return (
    <a href={href} className={className} style={style} onClick={go} onPointerEnter={soon} onTouchStart={soon} onFocus={soon}>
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
