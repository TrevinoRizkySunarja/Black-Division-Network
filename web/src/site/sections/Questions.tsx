import { COUNTS } from '../catalogue'

const QUESTIONS: [string, string][] = [
  ['Wat als de chatbot het antwoord niet weet?', 'Dan zegt hij dat er een collega naar kijkt en vraagt hij een naam en e-mailadres. Jij krijgt het gesprek met een concept-antwoord in het portaal en in de app.'],
  ['Hoe komt de chat op mijn website?', 'Met één regel code. Werkt je website met een beheerder of webbouwer, dan kan die de regel voor je plaatsen.'],
  ['Wie kan er goedkeuren?', 'Jij, en de teamleden aan wie jij de rol manager of hoger geeft. Een kijker kan wel meelezen, maar niets goedkeuren.'],
  ['Wat gebeurt er met de gegevens van mijn klanten?', 'Je klant geeft eerst toestemming voordat we een naam en e-mailadres opslaan. Na 90 dagen verwijderen we de gegevens, behalve als er nog een actie openstaat. We sluiten vooraf een verwerkersovereenkomst met je. De antwoorden worden geschreven met Claude, het taalmodel van Anthropic; dat bedrijf staat als subverwerker in die overeenkomst.'],
  ['Draaien al die agents echt?', `Nee. Van de ${COUNTS.total} draaien er ${COUNTS.running}. ${COUNTS.ready} hebben een uitgeschreven workflow die nog niet automatisch loopt, en ${COUNTS.needsTool} wachten op een tool die nog niet gekoppeld is. In het hoofdkantoor hierboven zie je per agent hoe het ervoor staat.`],
  ['Wat doet die handelsdesk hier?', 'Dat is een oefening van onszelf: agents testen handelsregels met nepgeld en echte koersen. Er gaat geen echt geld in om, het is geen advies en we verkopen het niet.'],
]

export function Questions() {
  return (
    <section id="vragen" aria-labelledby="vragen-kop" className="site-section border-t border-line">
      <div className="mx-auto grid max-w-[75rem] gap-x-16 gap-y-10 px-[var(--bd-gutter)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <h2 id="vragen-kop" className="bd-display text-display">Vragen vooraf.</h2>
        <div className="border-b border-line">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="vragen" className="site-question">
              <summary>
                <span>{question}</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 10h14" /><path className="site-question-bar" d="M10 3v14" /></svg>
              </summary>
              <p className="max-w-[38rem] pr-9 pb-6 text-pretty text-soft">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
