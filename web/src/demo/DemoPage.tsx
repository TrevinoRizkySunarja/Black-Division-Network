import { ThemeToggle } from '../theme/ThemeToggle'
import { ChatWidget } from '../widget/ChatWidget'
import { ContactForm } from './ContactForm'

const widgetKey = (import.meta.env.VITE_WIDGET_KEY as string | undefined) ?? ''

const prices = [
  ['Binnenband plakken', '€ 12,50'],
  ['Nieuwe binnenband incl. montage', '€ 22,50'],
  ['Kleine onderhoudsbeurt', '€ 45'],
  ['Grote onderhoudsbeurt', '€ 89'],
]

const hours = [
  ['Maandag – vrijdag', '09:00 – 18:00'],
  ['Zaterdag', '10:00 – 16:00'],
  ['Zondag', 'gesloten'],
]

/** Fictional demo business that shows the chat widget and contact form in context. */
export function DemoPage() {
  return (
    <div className="min-h-screen bg-paper text-earth">
      <div className="border-b border-crease bg-sand px-4 py-2 text-center font-mono text-[11px] tracking-widest text-dust uppercase">
        Demo-omgeving van Black Division · fictief bedrijf, geen echte bestellingen
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <a href="#top" className="font-display text-xl font-bold">Fietsfix Noord</a>
        <nav className="flex gap-6 text-sm">
          <a href="#prijzen" className="hover:text-rust">Prijzen</a>
          <a href="#contact" className="hover:text-rust">Contact</a>
        </nav>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-6xl gap-10 px-6 pt-10 pb-20 md:grid-cols-[1.3fr_1fr] md:items-end">
          <div>
            <p className="mb-4 font-mono text-xs tracking-widest text-rust uppercase">Fietsenmaker in Noord</p>
            <h1 className="text-5xl leading-[1.05] font-bold md:text-6xl">Je fiets weer rijklaar, meestal binnen twee dagen.</h1>
            <p className="mt-6 max-w-xl text-lg text-dust">
              Lekke band, piepende remmen of tijd voor een beurt? Stel je vraag in de chat rechtsonder of laat een bericht achter. Kleine reparaties doen we zonder afspraak.
            </p>
            <a href="#contact" className="d-button mt-8 inline-block">Stel je vraag</a>
          </div>
          <aside className="rounded-xl border border-crease bg-card p-6">
            <h2 className="text-lg font-semibold">Openingstijden</h2>
            <dl className="mt-4 space-y-2 text-sm">
              {hours.map(([day, time]) => (
                <div key={day} className="flex justify-between border-b border-crease pb-2 last:border-0">
                  <dt>{day}</dt>
                  <dd className="font-mono">{time}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </section>

        <section id="prijzen" className="border-y border-crease bg-sand/60">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="text-3xl font-bold">Prijzen</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {prices.map(([label, price]) => (
                <li key={label} className="flex items-baseline justify-between rounded-lg bg-card px-5 py-4">
                  <span>{label}</span>
                  <span className="font-mono text-lg">{price}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-dust">3 maanden garantie op reparaties. Betalen met pin of contant bij het ophalen.</p>
          </div>
        </section>

        <section id="contact" className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold">Contact</h2>
            <ol className="mt-6 space-y-4 text-dust">
              <li><span className="font-medium text-earth">Snelle vraag?</span> Gebruik de chat rechtsonder. Weet de chat het niet zeker, dan kijkt een collega mee.</li>
              <li><span className="font-medium text-earth">Langere vraag of offerte?</span> Vul het formulier in. We reageren binnen 1 werkdag per mail.</li>
              <li><span className="font-medium text-earth">Langskomen?</span> Kleine reparaties zonder afspraak tijdens openingstijden.</li>
            </ol>
            <p className="mt-8 text-xs text-dust">
              Privacy: we gebruiken je gegevens alleen om je vraag te beantwoorden en verwijderen ze na 90 dagen. Chatberichten kunnen door een AI-assistent worden beantwoord; antwoorden per mail worden altijd door een medewerker gecontroleerd.
            </p>
          </div>
          <div className="rounded-xl border border-crease bg-card p-6 md:p-8">
            <ContactForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-crease px-6 py-8 text-center text-xs text-dust">
        Fietsfix Noord is een fictief demobedrijf · Klantenservice door Black Division
      </footer>

      <ChatWidget widgetKey={widgetKey} className="right-4 bottom-20" />
      <ThemeToggle className="fixed right-4 bottom-4 z-50" />
    </div>
  )
}
