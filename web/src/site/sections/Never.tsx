const RULES = [
  ['Een prijs of termijn verzinnen', 'Staat er in een antwoord een getal dat niet in je kennisbank voorkomt, dan gaat het gesprek naar een mens.'],
  ['Een e-mail sturen zonder jouw akkoord', 'Elk antwoord per e-mail wacht tot jij het goedkeurt, of een collega aan wie jij dat recht geeft.'],
  ['Zelf een klacht of terugbetaling afhandelen', 'Ook juridische vragen en persoonsgegevens gaan altijd naar een medewerker.'],
] as const

export function Never() {
  return (
    <section aria-labelledby="nooit-kop" className="site-section">
      <div className="mx-auto grid max-w-[75rem] gap-x-16 gap-y-12 px-[var(--bd-gutter)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <h2 id="nooit-kop" className="bd-display text-display lg:sticky lg:top-32 lg:self-start">Wat de chatbot nooit doet.</h2>
        <ul className="lg:pt-2">
          {RULES.map(([rule, instead]) => (
            <li key={rule} className="site-rule">
              <h3 className="bd-heading text-[clamp(1.5rem,1.2rem+1.4vw,2.375rem)]">{rule}</h3>
              <p className="mt-3 max-w-[34rem] text-pretty text-soft">{instead}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
