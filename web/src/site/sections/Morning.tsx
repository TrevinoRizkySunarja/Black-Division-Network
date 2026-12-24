import { useRef } from 'react'
import dawnTall from '../assets/dawn-tall.webp'
import dawnWide from '../assets/dawn-wide.webp'
import { useScrollProgress } from '../motion'

const NIGHT = [
  ['Hele nacht', 'De chatbot beantwoordt wat in je kennisbank staat. Tracker registreert elke chat en elk formulier.'],
  ['03:00', 'Archivist verwijdert persoonsgegevens die ouder zijn dan 90 dagen.'],
  ['07:00', 'Commander zet de nacht op één pagina.'],
] as const

/** The lines of the real report (agents/.../customer/commander.py), with what each one is for instead of a figure. */
const LINES = [
  ['Chats ontvangen', 'Hoe druk het was.'],
  ['Overgedragen aan een medewerker', 'Hier wacht iemand op antwoord.'],
  ['Contactformulieren', 'Per bericht staat een concept klaar.'],
  ['Goedgekeurd en afgewezen', 'Wat jij en je team besloten.'],
  ['Nieuwe FAQ voorgesteld', 'Een vraag die steeds terugkomt.'],
] as const

/** The night ends here: the headquarters at sunrise, with the report on the table. A night scene in both themes. */
export function Morning() {
  const sheet = useRef<HTMLDivElement>(null)
  useScrollProgress(sheet, 1, 0.3)

  return (
    <section id="rapport" aria-labelledby="rapport-kop" className="site-night site-dawn">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" srcSet={dawnTall} width="1080" height="1620" />
        <img src={dawnWide} alt="" width="2160" height="1800" loading="lazy" decoding="async" className="site-dawn-picture" />
      </picture>
      <div className="relative mx-auto grid max-w-[75rem] gap-x-16 gap-y-14 px-[var(--bd-gutter)] lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div>
          <h2 id="rapport-kop" className="bd-display max-w-[12ch] text-display">Om 07:00 ligt je rapport klaar.</h2>
          <dl className="mt-10 max-w-[32rem]">
            {NIGHT.map(([time, text]) => (
              <div key={time} className="grid grid-cols-[6.5rem_1fr] gap-4 border-t border-[rgb(236_233_225/0.22)] py-4">
                <dt className={`text-[0.9375rem] ${/^\d/.test(time) ? 'bd-num pt-0.5' : 'font-medium'}`}>{time}</dt>
                <dd className="text-pretty">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="[perspective:1400px]">
          <div ref={sheet} data-theme="light" className="site-paper">
            <div className="flex items-baseline justify-between gap-4">
              <p className="bd-heading text-[1.75rem]">Rapport</p>
              <p className="text-[0.8125rem] text-muted">Voorbeeld</p>
            </div>
            <ul className="mt-5 border-t-2 border-text">
              {LINES.map(([line, use]) => (
                <li key={line} className="border-b border-line py-3">
                  <p className="font-medium">{line}</p>
                  <p className="text-[0.9375rem] text-muted">{use}</p>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[0.9375rem] text-pretty text-soft">In jouw rapport staan hier de aantallen van die nacht. Je leest het in het portaal en in de app.</p>
          </div>
        </div>
      </div>
    </section>
  )
}
