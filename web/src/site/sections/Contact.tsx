import type { ReactNode } from 'react'
import { ContactForm } from '../ContactForm'

type Props = {
  onOpenChat: () => void
  /** INTEGRATION POINT: <AgendaButton /> ("Zet in agenda") from ../AgendaButton. HomePage passes it in. */
  agenda?: ReactNode
}

export function Contact({ onOpenChat, agenda }: Props) {
  return (
    <section id="contact" aria-labelledby="contact-kop" className="site-section border-t border-line">
      <div className="mx-auto grid max-w-[75rem] gap-x-16 gap-y-12 px-[var(--bd-gutter)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <h2 id="contact-kop" className="bd-display text-display">Neem contact op.</h2>
          <p className="mt-6 max-w-[30rem] text-lead leading-normal text-pretty text-soft">
            Vertel welke vragen je klanten steeds stellen. We reageren binnen 1 werkdag per e-mail.
          </p>
          <div className="mt-8 max-w-[30rem] border-t border-line pt-6">
            <h3 className="bd-heading text-[1.25rem]">Eerst zelf proberen?</h3>
            <p className="mt-2 text-pretty text-soft">De chat op deze site draait op dezelfde agents. Stel een vraag, of vraag je geld terug en kijk wat er gebeurt.</p>
            <button type="button" onClick={onOpenChat} className="p-button-ghost mt-4 h-11!">Open de chat</button>
          </div>
          <div data-slot="agenda-button" className="mt-8 max-w-[30rem] empty:hidden">{agenda}</div>
        </div>
        <div>
          <ContactForm />
          <p id="privacy" className="mt-8 max-w-[38rem] scroll-mt-32 text-[0.9375rem] text-pretty text-muted">
            Privacy: we gebruiken je gegevens alleen om je vraag te beantwoorden en verwijderen ze na 90 dagen. Chatberichten kunnen door een AI-assistent worden beantwoord. Antwoorden per e-mail worden altijd door een medewerker gecontroleerd.
          </p>
        </div>
      </div>
    </section>
  )
}
