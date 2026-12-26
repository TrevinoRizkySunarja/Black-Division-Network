import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChatWidget } from '../widget/ChatWidget'
import { chooseMotion, deviceReducesMotion, useReducedMotion } from '../three/motion'
import { supportsWebGL } from '../three/webgl'
import { ContactBeat } from '../worlds/ui/ContactBeat'
import { Opening } from '../worlds/ui/Opening'
import { watchBack } from '../worlds/ui/passage'
import { WorldsFilm } from '../worlds/ui/WorldsFilm'
import { WorldsStills } from '../worlds/ui/WorldsStills'
import '../worlds/ui/worlds.css'
import { isWorldKey } from '../worlds/worlds'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { goTo, useAwayWhileReading, useSectionLinks } from './motion'
import './site.css'

const widgetKey = (import.meta.env.VITE_WIDGET_KEY as string | undefined) ?? ''
const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'
const TITLE = 'Black Division | Night Operations'

// before the router starts, so the way back can be shown first
watchBack()

/** Black Division's own website: a film through its nine parts, or the same story in still pictures. */
export function HomePage() {
  const onLinkClick = useSectionLinks()
  const chat = useRef<HTMLDivElement>(null)
  useAwayWhileReading(chat)
  const still = useReducedMotion()
  const [webgl] = useState(supportsWebGL)
  const [broken, setBroken] = useState(false)
  const film = webgl && !broken && !still

  // The page is drawn after the browser looked for the address' #section, so go there now.
  useEffect(() => {
    document.title = TITLE
    const id = window.location.hash.slice(1)
    // the film finds its own worlds
    if (!id || (film && isWorldKey(id))) return
    const target = document.getElementById(id)
    if (target) goTo(target)
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** The two versions have different lengths, so both start at the beginning. */
  function play(on: boolean) {
    flushSync(() => chooseMotion(on))
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
  }

  function openChat() {
    chat.current?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click()
    requestAnimationFrame(() => chat.current?.querySelector<HTMLInputElement>('input')?.focus())
  }

  const rest = <ContactBeat onOpenChat={openChat} />
  return (
    // The handler only turns clicks on real links into a cut; keyboard use arrives as a click as well.
    <div id="top" className="site site-night w-site" onClick={onLinkClick}>
      <a href="#contact" className="site-skip">Naar contact</a>
      <SiteHeader brand={brand} />
      <main tabIndex={-1}>
        {film
          ? <WorldsFilm onStill={() => play(false)} onFail={() => setBroken(true)}>{rest}</WorldsFilm>
          : (
            <WorldsStills
              onPlay={webgl && !broken ? () => play(true) : null}
              reason={deviceReducesMotion() ? 'Je apparaat vraagt om minder beweging, dus deze pagina staat stil.' : 'Je hebt de beweging uitgezet, dus deze pagina staat stil.'}
            >
              {rest}
            </WorldsStills>
          )}
      </main>
      <SiteFooter brand={brand} motion={webgl && !broken ? { on: film, set: play } : undefined} />
      <Opening still={!film} />
      <div ref={chat} className="site-chat"><ChatWidget widgetKey={widgetKey} /></div>
    </div>
  )
}
