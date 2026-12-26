import { contactEmail } from './email'
import { Emblem } from './Emblem'
import { PageLink } from './PageLink'
import { WORLDS } from '../worlds/worlds'

type Props = {
  brand: string
  /** the switch between the film and the still pictures, on the page that has both */
  motion?: { on: boolean; set: (on: boolean) => void }
}

export function SiteFooter({ brand, motion }: Props) {
  const email = contactEmail()
  return (
    <footer className="site-foot site-night">
      <div className="site-foot-in">
        <div className="flex items-start gap-4">
          <Emblem className="size-12 shrink-0" />
          <div>
            <p translate="no" className="font-display text-lg leading-tight font-bold tracking-[0.14em] uppercase">{brand}</p>
            <p className="mt-2 font-display text-[0.9375rem] font-semibold">In en uit. Zonder sporen.</p>
            <p className="mt-2 max-w-[24rem] text-sm text-pretty text-soft">
              AI-chatbots draait. De andere diensten zijn nieuw. Trading is een eigen lab op papier, zonder echt geld, en geen advies.
            </p>
            {email && <a href={`mailto:${email}`} className="site-nav-link -ml-3">{email}</a>}
          </div>
        </div>
        <nav aria-label="Voettekst" className="site-foot-links">
          {WORLDS.map((w) => <PageLink key={w.key} to={`/diensten/${w.key}`} className="site-nav-link">{w.name}</PageLink>)}
        </nav>
        <nav aria-label="Praktisch" className="site-foot-links">
          <PageLink to="/#contact" className="site-nav-link">Contact</PageLink>
          <PageLink to="/#privacy" className="site-nav-link">Privacy</PageLink>
          <PageLink to="/portal" className="site-nav-link">Portaal</PageLink>
          {motion && (
            <button type="button" className="site-nav-link cursor-pointer" onClick={() => motion.set(!motion.on)}>
              {motion.on ? 'Beweging stilzetten' : 'Met beweging bekijken'}
            </button>
          )}
        </nav>
        <p className="bd-num text-[0.8125rem] text-soft">© {new Date().getFullYear()} {brand}</p>
      </div>
    </footer>
  )
}
