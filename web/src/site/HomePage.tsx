import { Link } from 'react-router'
import { ThemeToggle } from '../theme/ThemeToggle'
import { ChatWidget } from '../widget/ChatWidget'
import { ContactForm } from './ContactForm'

const widgetKey = (import.meta.env.VITE_WIDGET_KEY as string | undefined) ?? ''
const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

const agents = [
  ['Tracker', 'Ziet alles binnenkomen', 'Logt elke chat en elk formulier en merkt het op als dezelfde vraag steeds terugkomt.'],
  ['Predictor', 'Weegt elk bericht', 'Herkent terugbetalingen, klachten, juridische vragen en persoonsgegevens, en schat in of de kennisbank het antwoord echt heeft.'],
  ['Commander', 'Beslist en handelt', 'Antwoordt, draagt het gesprek over aan een mens, of zet een concept-antwoord klaar dat jij goedkeurt.'],
] as const

const steps = [
  ['01', 'Kennismaking', 'We bespreken welke vragen je klanten stellen en wat je wilt automatiseren.'],
  ['02', 'Kennisbank', 'Je prijzen, openingstijden en voorwaarden gaan in de kennisbank. Alleen daarmee mag de chatbot antwoorden.'],
  ['03', 'Live op je site', 'Eén regel code zet de chat op je website. Het contactformulier hoort erbij.'],
  ['04', 'Jij houdt de regie', 'Je keurt antwoorden goed in het portaal of in de app, en leest elke ochtend om 07:00 het rapport.'],
] as const

const never = [
  'Prijzen, termijnen of percentages noemen die niet in je kennisbank staan.',
  'Een e-mail naar een klant sturen zonder jouw akkoord.',
  'Zelf afhandelen van terugbetalingen, klachten, juridische vragen of persoonsgegevens.',
]

/** Black Division's own website: its chat widget and contact form run on the agents themselves. */
export function HomePage() {
  return (
    <div className="bd-night min-h-screen text-text">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <a href="#top" className="flex items-center gap-3">
            <img src={`${import.meta.env.BASE_URL}emblem.svg`} alt="" className="h-8 w-8" />
            <span className="font-display text-lg font-extrabold tracking-[0.2em] uppercase">{brand}</span>
          </a>
          <nav className="flex items-center gap-6 text-sm text-muted">
            <a href="#agents" className="hidden hover:text-text sm:inline">Agents</a>
            <a href="#werkwijze" className="hidden hover:text-text sm:inline">Werkwijze</a>
            <a href="#contact" className="hover:text-text">Contact</a>
            <Link to="/portal" className="p-button-ghost h-9 px-3">Inloggen</Link>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-24 md:pt-28">
          <p className="p-label">Night operations · AI-klantenservice</p>
          <h1 className="mt-6 max-w-4xl text-5xl leading-[1.02] font-extrabold tracking-tight md:text-7xl">
            Klantenservice die doorwerkt als jij slaapt.
          </h1>
          <p className="mt-8 max-w-2xl text-lg text-muted">
            Drie AI-agents beantwoorden de vragen op je website vanuit je eigen kennisbank. Twijfelt de chatbot, dan neemt een mens het over. Er gaat geen e-mail de deur uit zonder jouw akkoord.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a href="#contact" className="p-button">Plan een kennismaking</a>
            <span className="p-button-ghost cursor-default">Of test de chat rechtsonder</span>
          </div>
        </section>

        <section id="agents" className="border-y border-line bg-panel/60">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <p className="p-label">De eenheid</p>
            <h2 className="mt-3 text-3xl font-bold md:text-4xl">Drie agents, één opdracht.</h2>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {agents.map(([name, tagline, text]) => (
                <article key={name} className="p-card">
                  <p className="font-mono text-xs tracking-widest text-signal uppercase">{tagline}</p>
                  <h3 className="mt-3 text-2xl font-bold">{name}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="werkwijze" className="mx-auto max-w-6xl px-6 py-20">
          <p className="p-label">Werkwijze</p>
          <h2 className="mt-3 text-3xl font-bold md:text-4xl">Van gesprek tot live.</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-4">
            {steps.map(([nr, title, text]) => (
              <li key={nr} className="border-t border-line pt-5">
                <span className="font-mono text-sm text-signal">{nr}</span>
                <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-line bg-panel/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-2">
            <div>
              <p className="p-label">Regels van de eenheid</p>
              <h2 className="mt-3 text-3xl font-bold md:text-4xl">Wat de chatbot nooit doet.</h2>
              <p className="mt-4 text-muted">Elk antwoord wordt gecontroleerd voordat het de klant bereikt. Komt er een getal in voor dat niet in je kennisbank staat, dan gaat het gesprek naar een mens.</p>
            </div>
            <ul className="space-y-3">
              {never.map((rule) => (
                <li key={rule} className="flex gap-3 rounded-lg border border-line bg-ink/60 p-4 text-sm">
                  <span aria-hidden="true" className="font-mono text-danger">✕</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="contact" className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-2">
          <div>
            <p className="p-label">Contact</p>
            <h2 className="mt-3 text-3xl font-bold md:text-4xl">Neem contact op.</h2>
            <ol className="mt-6 space-y-4 text-muted">
              <li><span className="font-medium text-text">Snelle vraag?</span> Gebruik de chat rechtsonder. Weet de chat het niet zeker, dan neemt een medewerker het over.</li>
              <li><span className="font-medium text-text">Kennismaking of offerte?</span> Vul het formulier in. We reageren binnen 1 werkdag per e-mail.</li>
            </ol>
            <p className="mt-8 text-xs text-muted">
              Privacy: we gebruiken je gegevens alleen om je vraag te beantwoorden en verwijderen ze na 90 dagen. Chatberichten kunnen door een AI-assistent worden beantwoord; antwoorden per e-mail worden altijd door een medewerker gecontroleerd.
            </p>
          </div>
          <div className="p-card p-6 md:p-8">
            <ContactForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-6 py-8 text-center font-mono text-[11px] tracking-widest text-muted uppercase">
        {brand} · AI-klantenservice · {new Date().getFullYear()}
      </footer>

      <ChatWidget widgetKey={widgetKey} className="right-4 bottom-20" />
      <ThemeToggle className="fixed right-4 bottom-4 z-50" />
    </div>
  )
}
