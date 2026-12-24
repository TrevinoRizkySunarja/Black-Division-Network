const euro = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const range = (from: number, to: number) => `${euro.format(from)} – ${euro.format(to)}`

/** From docs/business-model-canvas.md. Still to be tested with the first clients, hence "indicatief". */
const PRICES = [
  { name: 'Inrichting', when: 'eenmalig', price: range(250, 500), what: 'We vullen je kennisbank, zetten de chat op je website en koppelen het contactformulier.' },
  { name: 'Abonnement', when: 'per maand', price: range(49, 99), what: 'Hosting, updates en een maandelijkse controle: welke vragen gingen naar een mens, en wat hoort er dus nog in de kennisbank?' },
]

const START = [
  ['Kennismaking', 'We bespreken welke vragen je klanten stellen en wat je wilt automatiseren.'],
  ['Kennisbank', 'Je levert je prijzen, openingstijden en voorwaarden aan. Alleen daaruit mag de chatbot antwoorden.'],
  ['Op je website', 'Eén regel code zet de chat op je site.'],
  ['In gebruik', 'Je keurt antwoorden goed en leest elke ochtend het rapport.'],
] as const

export function Prices() {
  return (
    <section id="prijzen" aria-labelledby="prijzen-kop" className="site-section border-t border-line">
      <div className="mx-auto max-w-[75rem] px-[var(--bd-gutter)]">
        <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end">
          <h2 id="prijzen-kop" className="bd-display text-display">Wat het kost.</h2>
          <p className="max-w-[36rem] text-lead leading-normal text-pretty text-soft">
            Deze prijzen zijn indicatief en inclusief btw. Na een gratis kennismaking krijg je een vaste prijs voor de inrichting en een vast bedrag per maand.
          </p>
        </div>

        <table className="site-prices">
          <caption className="sr-only">Indicatieve prijzen</caption>
          <thead className="sr-only">
            <tr><th scope="col">Onderdeel</th><th scope="col">Indicatieve prijs</th><th scope="col">Wat je krijgt</th></tr>
          </thead>
          <tbody>
            {PRICES.map(({ name, when, price, what }) => (
              <tr key={name}>
                <th scope="row"><span className="bd-heading block text-[1.375rem]">{name}</span> <span className="text-muted">{when}</span></th>
                <td className="site-price"><span className="bd-num text-num-xl whitespace-nowrap">{price}</span> <span className="block text-[0.9375rem] text-muted">indicatief, inclusief btw</span></td>
                <td className="text-pretty text-soft">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-20 grid gap-x-16 gap-y-8 lg:mt-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <h3 className="bd-heading text-[clamp(1.5rem,1.2rem+1.4vw,2.375rem)]">Van gesprek tot live</h3>
          <ol>
            {START.map(([name, text], i) => (
              <li key={name} className="grid grid-cols-[2rem_1fr] gap-x-4 border-t border-line py-5 last:border-b sm:grid-cols-[2rem_10rem_1fr]">
                <span aria-hidden="true" className="bd-num pt-0.5 text-[0.9375rem] text-muted">{i + 1}</span>
                <p className="font-medium">{name}</p>
                <p className="col-start-2 text-pretty text-soft sm:col-start-3">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
