import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../three/webgl'

const QUESTION = 'Mijn bestelling is niet aangekomen. Ik wil graag mijn geld terug.'
const DRAFT = 'Wat vervelend dat je bestelling niet is aangekomen. We zoeken uit waar het pakket is gebleven en komen hier zo snel mogelijk op terug.'

const STEPS = [
  ['Tracker', 'Registreert het bericht, ook midden in de nacht.'],
  ['Predictor', 'Herkent dat het om een terugbetaling gaat. Daar mag de chatbot niet zelf over beslissen.'],
  ['Commander', 'Draagt het gesprek over aan een mens en schrijft alvast een concept-antwoord.'],
  ['Jij', 'Leest het concept, past het aan en keurt het goed, in het portaal of op je telefoon. Pas daarna krijgt de klant antwoord.'],
] as const

/** One message on its way through the checks, as a stack of sheets. The last one is really yours to approve. */
export function Approval() {
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLLIElement | null)[]>([])
  const deck = useRef<HTMLDivElement>(null)

  // The last step that has come up past the lower middle of the screen brings its sheet to the front. This runs on
  // a crossing only, so a step chosen by hand stays until the visitor scrolls on.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(() => {
      const passed = steps.current.filter((el) => el && el.getBoundingClientRect().top < window.innerHeight * 0.66)
      setActive(Math.max(0, passed.length - 1))
    }, { rootMargin: '0px 0px -34% 0px' })
    steps.current.forEach((el) => { if (el) observer.observe(el) })
    return () => observer.disconnect()
  }, [])

  function tilt(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return
    const box = e.currentTarget.getBoundingClientRect()
    deck.current?.style.setProperty('--tx', ((e.clientX - box.left) / box.width - 0.5).toFixed(3))
    deck.current?.style.setProperty('--ty', ((e.clientY - box.top) / box.height - 0.5).toFixed(3))
  }
  function level() {
    deck.current?.style.setProperty('--tx', '0')
    deck.current?.style.setProperty('--ty', '0')
  }

  const sheets: [string, ReactNode][] = [
    ['Nieuw bericht in de chat', <Message key="m" />],
    ['Beoordeling', <Assessment key="a" />],
    ['Wat de klant ziet', <Handoff key="h" />],
    ['Wacht op jou', <Decision key="d" />],
  ]

  return (
    <section id="goedkeuren" aria-labelledby="goedkeuren-kop" className="site-section">
      <div className="mx-auto max-w-[75rem] px-[var(--bd-gutter)]">
        <h2 id="goedkeuren-kop" className="bd-display max-w-[14ch] text-display">Jij hebt het laatste woord.</h2>
        <p className="mt-6 max-w-[38rem] text-lead leading-normal text-pretty text-soft">
          Staat het antwoord in je kennisbank, dan antwoordt de chatbot meteen. Bij een klacht, een terugbetaling of twijfel gaat het bericht langs deze vier stappen.
        </p>

        <div className="mt-10 grid gap-x-16 lg:mt-16 lg:grid-cols-2">
          <div className="site-deck-frame lg:order-2" onPointerMove={tilt} onPointerLeave={level}>
            <div ref={deck} className="site-deck" role="group" aria-label="Voorbeeld van een bericht op weg naar jouw goedkeuring">
              {sheets.map(([title, body], i) => (
                <div
                  key={title}
                  className="site-sheet"
                  inert={i !== active}
                  data-place={i < active ? 'past' : i === active ? 'front' : 'behind'}
                  style={{ '--d': i - active } as CSSProperties}
                >
                  <div className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-3.5">
                    <p className="bd-heading text-[1.0625rem]">{title}</p>
                    <span className="text-[0.8125rem] text-muted">Voorbeeld</span>
                  </div>
                  <div className="flex grow flex-col p-5">{body}</div>
                </div>
              ))}
            </div>
          </div>

          <ol className="lg:order-1 lg:py-[8vh]">
            {STEPS.map(([name, text], i) => (
              <li
                key={name}
                ref={(el) => { steps.current[i] = el }}
                data-active={i === active || undefined}
                className="site-step"
              >
                <span aria-hidden="true" className="bd-num text-[0.9375rem] text-muted">{i + 1}</span>
                <div>
                  <h3 className="bd-heading text-[1.375rem] lg:text-[1.75rem]">
                    {/* the button covers the whole step */}
                    <button type="button" aria-current={i === active ? 'step' : undefined} onClick={() => setActive(i)} className="text-left after:absolute after:inset-0">{name}</button>
                  </h3>
                  <p className="mt-2 max-w-[28rem] text-pretty text-soft">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

const Bubble = ({ children }: { children: ReactNode }) => (
  <p className="max-w-[88%] rounded-card border border-line-strong bg-raised px-4 py-3 leading-normal">{children}</p>
)

function Message() {
  return (
    <>
      <Bubble>{QUESTION}</Bubble>
      <p className="mt-2 bd-num text-[0.8125rem] text-muted">02:14</p>
      <Facts rows={[['Bron', 'Chat op je website'], ['Status', 'Geregistreerd']]} />
    </>
  )
}

function Assessment() {
  return (
    <>
      <Bubble>Mijn bestelling is niet aangekomen. Ik wil graag mijn <mark className="bg-transparent font-medium text-warn underline decoration-warn underline-offset-4">geld terug</mark>.</Bubble>
      <Facts rows={[['Herkend', 'Terugbetaling'], ['Zelf antwoorden', 'Mag niet'], ['Volgende stap', 'Naar een mens']]} />
    </>
  )
}

function Handoff() {
  return (
    <>
      <Bubble>{QUESTION}</Bubble>
      <p className="mt-3 ml-auto max-w-[88%] rounded-card bg-signal-dim px-4 py-3 leading-normal">
        Daar kijkt een collega even naar. Laat hieronder je naam en e-mailadres achter, dan krijg je zo snel mogelijk antwoord, hier in de chat en per mail.
      </p>
      <Facts rows={[['Voor jou', 'Concept-antwoord klaar']]} />
    </>
  )
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-auto pt-5 text-[0.9375rem]">
      {rows.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 border-t border-line py-2.5">
          <dt className="text-muted">{name}</dt>
          <dd className="text-right font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Works like the card in the portal, but nothing leaves this page. */
function Decision() {
  const [state, setState] = useState<'open' | 'approved' | 'rejected'>('open')
  const [text, setText] = useState(DRAFT)
  const again = useRef<HTMLButtonElement>(null)
  const approve = useRef<HTMLButtonElement>(null)
  const decided = useRef(false)

  useEffect(() => {
    if (state !== 'open') again.current?.focus({ preventScroll: true })
    else if (decided.current) approve.current?.focus({ preventScroll: true })
    decided.current = state !== 'open'
  }, [state])

  return (
    <>
      <label htmlFor="voorbeeld-antwoord" className="text-[0.9375rem] text-muted">Antwoord aan de klant</label>
      <textarea
        id="voorbeeld-antwoord"
        name="voorbeeld-antwoord"
        autoComplete="off"
        value={text}
        readOnly={state !== 'open'}
        onChange={(e) => setText(e.target.value)}
        maxLength={400}
        className="site-input mt-2 min-h-32 grow resize-none read-only:text-soft"
      />
      <div className="mt-4 min-h-[6.25rem]">
        {state === 'open' ? (
          <div className="grid grid-cols-2 gap-2">
            <button ref={approve} type="button" className="p-button h-12!" disabled={text.trim() === ''} onClick={() => setState('approved')}>Goedkeuren</button>
            <button type="button" className="p-button-ghost h-12! uppercase" onClick={() => setState('rejected')}>Afwijzen</button>
          </div>
        ) : (
          <div className="site-stamp">
            <p role="status" className="leading-normal">
              <strong className={`font-semibold ${state === 'approved' ? 'text-ok' : 'text-danger'}`}>{state === 'approved' ? 'Goedgekeurd.' : 'Afgewezen.'}</strong>{' '}
              {state === 'approved' ? 'In het echt krijgt de klant dit antwoord nu, in de chat en per mail.' : 'Er gaat niets naar de klant.'}
            </p>
            <button ref={again} type="button" className="mt-1 -ml-2 inline-flex min-h-11 items-center px-2 text-[0.9375rem] text-soft underline underline-offset-4 hover:text-text" onClick={() => { setState('open'); setText(DRAFT) }}>Opnieuw proberen</button>
          </div>
        )}
      </div>
    </>
  )
}
