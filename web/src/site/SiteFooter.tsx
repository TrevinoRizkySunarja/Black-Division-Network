import { COUNTS } from './catalogue'
import { Emblem } from './Emblem'
import { PageLink } from './PageLink'

export function SiteFooter({ brand }: { brand: string }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[75rem] gap-x-16 gap-y-10 px-[var(--bd-gutter)] pt-16 pb-28 lg:grid-cols-[1fr_auto]">
        <div className="flex items-start gap-4">
          <Emblem className="size-12 shrink-0" />
          <div>
            <p translate="no" className="font-display text-lg leading-tight font-bold tracking-[0.14em] uppercase">{brand}</p>
            <p className="mt-2 max-w-[26rem] text-sm text-pretty text-muted">
              AI-klantenservice voor kleine bedrijven. Van de {COUNTS.total} agents op deze site draaien er {COUNTS.running}. Trading is een oefening op papier, zonder echt geld, en geen advies.
            </p>
          </div>
        </div>
        <nav aria-label="Voettekst" className="-ml-3 flex flex-wrap content-start lg:justify-end">
          {[['#afdelingen', 'Afdelingen'], ['#prijzen', 'Prijzen'], ['#privacy', 'Privacy'], ['#contact', 'Contact']].map(([href, label]) => (
            <a key={href} href={href} className="site-nav-link">{label}</a>
          ))}
          <PageLink to="/portal" className="site-nav-link">Portaal</PageLink>
        </nav>
        <p className="bd-num text-[0.8125rem] text-muted">© {new Date().getFullYear()} {brand}</p>
      </div>
    </footer>
  )
}
