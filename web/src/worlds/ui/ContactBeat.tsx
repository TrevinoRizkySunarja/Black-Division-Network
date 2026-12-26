import { useState } from 'react'
import { ContactForm } from '../../site/ContactForm'
import { DemoPlanner } from '../../site/DemoPlanner'
import { contactEmail } from '../../site/email'

const staticDemo = import.meta.env.VITE_STATIC_DEMO === '1'

/** The last beat: first light over the base, and three ways to get in touch. */
export function ContactBeat({ onOpenChat }: { onOpenChat: () => void }) {
  const [preferred, setPreferred] = useState<string>()
  const email = contactEmail()
  return (
    <section id="contact" aria-labelledby="contact-kop" className="w-contact">
      <div className="w-contact-head">
        <h2 id="contact-kop" className="w-title">Neem contact op</h2>
        <p className="w-lead">Vertel wat er nu te veel tijd kost. We antwoorden binnen 1 werkdag per e-mail.</p>
        {email && <a className="w-mail" href={`mailto:${email}`}>{email}</a>}
      </div>
      <div className="w-contact-sheet">
        <div className="w-contact-form">
          <h3 className="bd-heading">Schrijf ons</h3>
          <ContactForm preferred={preferred} />
          <p id="privacy" className="w-small">
            Privacy: we gebruiken je gegevens alleen om je vraag te beantwoorden en verwijderen ze na 90 dagen. Chatberichten kunnen door een AI-assistent worden beantwoord. Antwoorden per e-mail worden altijd door een medewerker gecontroleerd.
          </p>
        </div>
        <div className="w-contact-plan">
          <h3 className="bd-heading">Plan een kennismaking</h3>
          <DemoPlanner onPick={setPreferred} />
          <div className="w-contact-try">
            <h3 className="bd-heading">Eerst zelf proberen?</h3>
            <p>{staticDemo ? 'Dit is een testversie: de chat antwoordt met voorbeeldteksten en het formulier verstuurt niets.' : 'De chat op deze site draait op onze eigen agents. Stel een vraag, of vraag je geld terug en kijk wat er gebeurt.'}</p>
            <button type="button" onClick={onOpenChat} className="p-button-ghost mt-4 h-11!">Open de chat</button>
          </div>
        </div>
      </div>
    </section>
  )
}
