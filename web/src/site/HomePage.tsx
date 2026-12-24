import { useEffect, useRef } from 'react'
import { ChatWidget } from '../widget/ChatWidget'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { departmentFromHash } from './departmentHash'
import { goTo, useAwayWhileReading, useSectionLinks } from './motion'
import { Approval } from './sections/Approval'
import { Contact } from './sections/Contact'
import { Explore } from './sections/Explore'
import { Morning } from './sections/Morning'
import { Never } from './sections/Never'
import { Prices } from './sections/Prices'
import { Questions } from './sections/Questions'
import { ScrollFilm } from './sections/ScrollFilm'
import './site.css'

const widgetKey = (import.meta.env.VITE_WIDGET_KEY as string | undefined) ?? ''
const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** Black Division's own website. Its chat and contact form run on the agents themselves. */
export function HomePage() {
  const onLinkClick = useSectionLinks()
  const chat = useRef<HTMLDivElement>(null)
  useAwayWhileReading(chat)

  // The page is drawn after the browser looked for the address' #section, so go there now.
  useEffect(() => {
    const { hash } = window.location
    const id = departmentFromHash(hash) ? 'afdelingen' : hash.slice(1)
    const target = id && document.getElementById(id)
    if (target) goTo(target)
  }, [])

  function openChat() {
    chat.current?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click()
    requestAnimationFrame(() => chat.current?.querySelector<HTMLInputElement>('input')?.focus())
  }

  return (
    // The handler only turns clicks on real links into a cut; keyboard use arrives as a click as well.
    <div id="top" className="site bd-page-in" onClick={onLinkClick}>
      <a href="#inhoud" className="site-skip">Naar de inhoud</a>
      <SiteHeader brand={brand} />
      <main>
        <h1 className="sr-only">{brand}: AI-klantenservice voor kleine bedrijven</h1>
        <div id="film"><ScrollFilm /></div>
        <div id="inhoud">
          <Explore />
          <Approval />
          <Morning />
          <Never />
          <Prices />
          <Questions />
          {/* When site/AgendaButton.tsx is there: <Contact onOpenChat={openChat} agenda={<AgendaButton />} /> */}
          <Contact onOpenChat={openChat} />
        </div>
      </main>
      <SiteFooter brand={brand} />
      <div ref={chat} className="site-chat"><ChatWidget widgetKey={widgetKey} /></div>
    </div>
  )
}
