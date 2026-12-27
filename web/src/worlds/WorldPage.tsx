import { Component, Suspense, lazy, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useNavigationType } from 'react-router'
import { PageLink } from '../site/PageLink'
import { chooseMotion, useReducedMotion } from '../three/motion'
import { CONTENT } from './content'
import { keepPlace, placeOf, thisStep } from './film/visit'
import { useWorldText, type Text } from './text'
import { Scene, WorldHero, actionsOf, colours } from './WorldHero'
import { ROLES, WORLDS, type WorldKey } from './worlds'

const CandleStage = lazy(() => import('../trading3d/CandleStage'))
const PilotAd = lazy(() => import('../trading3d/pilot/PilotAd'))

const email = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? ''

/** The last step belongs to a person. The chat answers known questions by itself, so its text differs. */
const YOU: Partial<Record<WorldKey, string>> = {
  chatbots: 'Bepaalt wat er in de kennisbank staat en keurt elke e-mail aan een klant goed.',
}

/**
 * One world in depth: what you get, how it goes, who works on it, an example, and how to start. With `text` it is a
 * preview (worlds/WorldPreview): it shows that text and leaves the title, the scroll and the focus alone.
 */
export function WorldPage({ worldKey, text: given }: { worldKey: WorldKey; text?: Text }) {
  const at = WORLDS.findIndex((w) => w.key === worldKey)
  const world = WORLDS[at]
  const c = CONTENT[worldKey]
  const words = useWorldText(worldKey, given)
  const preview = given !== undefined
  const next = WORLDS[(at + 1) % WORLDS.length]
  const prev = WORLDS[(at - 1 + WORLDS.length) % WORLDS.length]
  const still = useReducedMotion()
  const title = useRef<HTMLHeadingElement>(null)
  const arrived = useNavigationType()
  const sale = world.forSale

  useEffect(() => {
    if (preview) return
    document.title = `${world.name} | Black Division`
    if (arrived !== 'POP') title.current?.focus({ preventScroll: true })
  }, [world, arrived, preview])

  // The page keeps its own place. The browser would already scroll the old page, before this one is there.
  useLayoutEffect(() => {
    if (preview) return
    const step = thisStep()
    window.history.scrollRestoration = 'manual'
    window.scrollTo({ top: arrived === 'POP' ? placeOf(step) : 0, behavior: 'instant' })
    let y = window.scrollY
    const read = () => { y = window.scrollY }
    const keep = () => keepPlace(step, y)
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('pagehide', keep)
    return () => {
      window.history.scrollRestoration = 'auto'
      window.removeEventListener('scroll', read)
      window.removeEventListener('pagehide', keep)
      keep()
    }
  }, [worldKey, arrived, preview])

  return (
    <main className="wp" data-preview={preview || undefined} data-world={worldKey} style={colours(world)} key={worldKey}>
      <WorldHero worldKey={worldKey} line={words.line} film={!still && !preview} title={title}>
        {sale && <PageLink to="/#contact" className="wp-button">{actionsOf(still).contact}</PageLink>}
        <button type="button" className="wp-quiet" onClick={() => chooseMotion(still)}>{actionsOf(still).motion}</button>
      </WorldHero>

      {!sale && (
        <Suspense fallback={<div className="wp-loading" />}>
          <Part><CandleStage autoplay still={preview} /></Part>
          <Part><PilotAd still={preview} /></Part>
        </Suspense>
      )}

      <section className="wp-intro" aria-label="Waar dit over gaat">
        {!sale && <h2 id="wp-steps" className="bd-display">Zo testen we een regel</h2>}
        <p>{words.intro}</p>
        <ul className="wp-facts" aria-label="In het kort">{words.facts.map((f, i) => <li key={i}>{f}</li>)}</ul>
      </section>

      {sale && (
        <section className="wp-get" aria-labelledby="wp-get">
          <h2 id="wp-get" className="bd-display">Dit krijg je</h2>
          <ul>{words.get.map((g) => <li key={g}>{g}</li>)}</ul>
        </section>
      )}

      <section aria-labelledby="wp-steps">
        {sale && <h2 id="wp-steps" className="sr-only">Zo werkt het</h2>}
        <ol className="wp-steps">
          {words.steps.map((s, i) => (
            <li key={i} className="wp-step" data-step={i + 1}>
              <Scene world={worldKey} file={`step-${i + 1}.webp`} />
              <div className="wp-step-text">
                <h3 className="bd-display">{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {sale ? (
        <section className="wp-team" aria-labelledby="wp-team">
          <h2 id="wp-team" className="bd-display">Eén opdracht, vijf paar ogen</h2>
          <p className="wp-lead">
            {worldKey === 'chatbots'
              ? 'Vijf AI-agents verdelen het werk. De eerste drie draaien bij elk chatbericht, de laatste twee helpen bij de kennisbank.'
              : 'Vijf AI-agents geven je opdracht aan elkaar door. Ze werken met wat jij aanlevert en zoeken niets op internet.'}
          </p>
          <ol className="wp-relay">
            {ROLES.map((r, i) => (
              <li key={r.key} style={{ '--i': i } as CSSProperties} data-role={r.key}>
                <span className="wp-rail" aria-hidden="true"><i /></span>
                <h3 className="bd-heading">{r.name}</h3>
                <p>{c.team[r.key]}</p>
                {r.key === 'reflector' && <p className="wp-return">Niet goed? Dan gaat het hooguit één keer terug naar de Maker.</p>}
              </li>
            ))}
            <li className="wp-you" style={{ '--i': 5 } as CSSProperties}>
              <h3 className="bd-heading">Jij</h3>
              <p>{YOU[worldKey] ?? 'Er gaat niets naar buiten zonder menselijk akkoord. Wij kijken het na, jij beslist.'}</p>
            </li>
          </ol>
        </section>
      ) : <Soon get={words.get} need={words.need} />}

      <section className="wp-example" aria-labelledby="wp-example">
        <h2 id="wp-example" className="bd-heading">{c.example.title}</h2>
        <div data-testid="example"><Example world={worldKey} body={c.example.body} /></div>
      </section>

      <section className="wp-never" aria-labelledby="wp-never">
        <h2 id="wp-never" className="bd-heading">Wat we nooit doen</h2>
        <ul className="bd-heading">{c.never.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>

      {sale ? (
        <section className="wp-start" aria-labelledby="wp-start">
          <div>
            <h2 id="wp-start" className="bd-display">{worldKey === 'chatbots' ? 'Wat het kost' : 'Prijs na kennismaking'}</h2>
            {worldKey === 'chatbots' ? (
              // same indicative prices as the home page (site/sections/Prices.tsx)
              <p className="wp-lead">Eenmalig € 250 tot € 500 voor de inrichting en € 49 tot € 99 per maand. Dit is indicatief en inclusief btw. Na de kennismaking krijg je een vaste prijs.</p>
            ) : (
              <p className="wp-lead">Deze dienst is nieuw. We bespreken eerst wat je nodig hebt en noemen dan een vaste prijs. Pas daarna beslis je.</p>
            )}
            <div className="wp-actions">
              <PageLink to="/#contact" className="wp-button">Plan een kennismaking</PageLink>
              {email && <a className="wp-quiet" href={`mailto:${email}?subject=${encodeURIComponent(world.name)}`}>{email}</a>}
            </div>
          </div>
          <div className="wp-need">
            <h3 className="bd-heading">Neem dit mee</h3>
            <ul>{words.need.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        </section>
      ) : (
        <section className="wp-start wp-own" aria-labelledby="wp-start">
          <div>
            <h2 id="wp-start" className="bd-display">Wil je zo’n agent voor je eigen werk?</h2>
            <p className="wp-lead">De Pilot is van ons en niet te koop. Wel bouwen we iets op maat voor de taak die jou nu te veel tijd kost, en zoeken we antwoorden in je eigen cijfers.</p>
            <div className="wp-actions">
              <PageLink to="/diensten/software" className="wp-button">Bekijk software en apps</PageLink>
              <PageLink to="/diensten/data" className="wp-button">Bekijk data-analyse</PageLink>
              <PageLink to="/#contact" className="wp-quiet">Stuur een bericht</PageLink>
              {email && <a className="wp-quiet" href={`mailto:${email}?subject=${encodeURIComponent(world.name)}`}>{email}</a>}
            </div>
          </div>
        </section>
      )}

      <nav className="wp-next" aria-label="Andere onderdelen" style={colours(next)}>
        <PageLink to={`/diensten/${next.key}`} className="wp-next-door">
          <Scene world={next.key} file="cover.webp" phone="cover-phone.webp" />
          <span className="wp-next-text">
            <span className="wp-status">Volgende</span>
            <span className="bd-display">{next.name}</span>
          </span>
        </PageLink>
        <div className="wp-back">
          <PageLink to={`/diensten/${prev.key}`} className="wp-quiet">Vorige: {prev.name}</PageLink>
          <PageLink to="/" className="wp-quiet">Terug naar het begin</PageLink>
        </div>
      </nav>
    </main>
  )
}

/** A part that cannot be loaded, on a bad connection or just after an update, must not take the page with it. */
class Part extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    return this.state.broken ? <p className="wp-broken" role="status">Dit deel kon niet worden geladen. Ververs de pagina om het nog eens te proberen.</p> : this.props.children
  }
}

/* ------------------------------------------------------------------ trading: a service that is not there yet */

function Soon({ get, need }: { get: string[]; need: string[] }) {
  return (
    <section className="wp-get wp-soon" aria-labelledby="wp-soon">
      <p className="wp-soon-state">In voorbereiding</p>
      <h2 id="wp-soon" className="bd-display">Strategie laten testen</h2>
      <p className="wp-lead">Jij brengt de regel, wij testen hem op koersen die hij nooit zag. Je leest de uitkomst, ook als die tegenvalt. We zeggen nooit of je moet kopen of verkopen. Aanmelden kan nog niet.</p>
      <h3 className="bd-heading">Dit zou in je rapport staan</h3>
      <ul>{get.map((g) => <li key={g}>{g}</li>)}</ul>
      <div className="wp-soon-need">
        <h3 className="bd-heading">Dit heeft een eerlijke test nodig</h3>
        <ul>{need.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ the example, drawn as the thing it is */

type Line = { label: string; text: string; cells: string[] }
const parse = (body: string): Line[] =>
  body.split('\n').map((line) => {
    const [, label = '', text = line] = /^([^:|]{2,34}): (.*)$/.exec(line) ?? []
    return { label, text, cells: text.split(' | ') }
  })

function Example({ world, body }: { world: WorldKey; body: string }) {
  const lines = parse(body)
  return <>{DRAW[world](lines)}</>
}

const pick = (lines: Line[], ...labels: string[]) => lines.filter((l) => labels.includes(l.label))
/** The same, in the order asked for. */
const inOrder = (lines: Line[], ...labels: string[]) => labels.flatMap((l) => pick(lines, l))
const rows = (lines: Line[]) => lines.filter((l) => !l.label)
const text = (lines: Line[], label: string) => pick(lines, label)[0]?.text ?? ''

/** The margin of the example: why it is the way it is. */
const Notes = ({ lines }: { lines: Line[] }) => (
  <dl className="ex-notes">
    {lines.map((l) => <div key={l.label + l.text}><dt>{l.label}</dt><dd>{l.cells.join(' ')}</dd></div>)}
  </dl>
)

const DRAW: Record<WorldKey, (lines: Line[]) => ReactNode> = {
  chatbots: (lines) => (
    <div className="ex-chat">
      <ol>
        {pick(lines, 'Chat', 'Klant').map((l) => (
          <li key={l.text} data-from={l.label}><span className="sr-only">{l.label}: </span>{l.text}</li>
        ))}
      </ol>
      <Notes lines={inOrder(lines, 'Voor de eigenaar')} />
    </div>
  ),

  software: (lines) => (
    <div className="ex-app">
      <div className="ex-phone">
        <p className="ex-phone-top"><strong>{pick(lines, 'Scherm')[0]?.cells[0]}</strong> <span>{pick(lines, 'Scherm')[0]?.cells[1]}</span></p>
        <ul>
          {rows(lines).map(({ cells: [time, job, who, state] }) => (
            <li key={time} data-state={state}><time>{time}</time><p>{job}</p><span>{who}</span> <b>{state}</b></li>
          ))}
        </ul>
      </div>
      <div className="ex-tests">
        <h3 className="bd-heading">Testlijst</h3>
        <ol>{pick(lines, 'Test').map(({ cells: [what, result] }) => <li key={what}>{what} <b>{result}</b></li>)}</ol>
        <Notes lines={inOrder(lines, 'Later')} />
      </div>
    </div>
  ),

  growth: (lines) => (
    <div className="ex-research">
      <p className="ex-question bd-heading">{text(lines, 'Vraag')}</p>
      <ul className="ex-groups">
        {rows(lines).map(({ cells: [group, sent, yes, why] }) => (
          <li key={group}>
            <h3 className="bd-heading">{group}</h3>
            <span className="ex-dots" aria-hidden="true">{Array.from({ length: parseInt(sent) }, (_, i) => <i key={i} data-on={i < parseInt(yes) || undefined} />)}</span>
            <p className="ex-count">{sent}, {yes}</p>
            <p>{why}</p>
          </li>
        ))}
      </ul>
      <div className="ex-result">
        <blockquote>{text(lines, 'Bericht')}</blockquote>
        <Notes lines={inOrder(lines, 'Keuze', 'Nagaan')} />
      </div>
    </div>
  ),

  admin: (lines) => (
    <div className="ex-desk">
      <div className="ex-invoice">
        <p className="ex-invoice-top"><strong className="bd-heading">Schildersbedrijf Kwast</strong> <span>{pick(lines, 'Factuur')[0]?.cells.join(', ')}</span></p>
        <p>{text(lines, 'Aan')}</p>
        <p>{text(lines, 'Klus')}</p>
        <table>
          <thead><tr><th scope="col">Omschrijving</th><th scope="col">Bedrag</th><th scope="col">Bron</th></tr></thead>
          <tbody>{rows(lines).map(({ cells: [what, amount, source] }) => <tr key={what} data-open={/vraag|voorbehoud/.test(source) || undefined}><th scope="row">{what}</th><td>{amount}</td><td>{source}</td></tr>)}</tbody>
        </table>
      </div>
      <Notes lines={inOrder(lines, 'Vraag 1', 'Vraag 2', 'Compleet')} />
    </div>
  ),

  ads: (lines) => {
    const split = lines.findIndex((l) => l.label === 'Versie B')
    const versions = [lines.slice(0, split), lines.slice(split)]
    return (
      <div className="ex-ads">
        {versions.map((v, i) => (
          <article key={i} className="ex-ad">
            <p className="ex-ad-top"><span>De Vroege Vogel</span> <span>Advertentie</span></p>
            <p className="ex-ad-head bd-display">{text(v, 'Kop')}</p>
            <p>{text(v, 'Tekst')}</p>
            <span className="ex-ad-button">{text(lines, 'Knop')}</span>
            <p className="ex-ad-angle">Versie {i ? 'B' : 'A'}: {v[0].text}</p>
          </article>
        ))}
        <Notes lines={inOrder(lines, 'Beeld', 'Bewijs', 'Geschrapt', 'Test')} />
      </div>
    )
  },

  faceless: (lines) => (
    <div className="ex-film">
      <ol tabIndex={0} aria-label="Storyboard, vijf beelden">
        {rows(lines).map(({ cells: [time, picture, voice] }) => (
          <li key={time}><time>{time}</time><p className="ex-shot">{picture}</p><p className="ex-voice">{voice}</p></li>
        ))}
      </ol>
      <Notes lines={inOrder(lines, 'Label', 'Nagekeken')} />
    </div>
  ),

  data: (lines) => (
    <div className="ex-data">
      <p className="ex-question bd-heading">{text(lines, 'Vraag')}</p>
      <figure>
        <table>
          <caption className="sr-only">Kassabonnen per uur tussen 12 en 14 uur</caption>
          <thead><tr><th scope="col">Dag</th><th scope="col">Gemiddeld</th><th scope="col">Rustigste week</th><th scope="col">Drukste week</th></tr></thead>
          <tbody>
            {rows(lines).map(({ cells: [day, mid, low, high] }) => (
              <tr key={day} style={{ '--mid': mid, '--low': low, '--high': high } as CSSProperties} data-over={+mid >= 28 || undefined}>
                <th scope="row">{day}</th><td className="ex-mid">{mid}</td><td className="ex-low">{low}</td><td className="ex-high">{high}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <figcaption>Bonnen per uur: het gemiddelde, met de rustigste en de drukste week. De lijn staat op 28.</figcaption>
      </figure>
      <Notes lines={inOrder(lines, 'Antwoord', 'Advies', 'Onbekend', 'Grens', 'Bron')} />
    </div>
  ),

  books: (lines) => (
    <div className="ex-shop">
      <div className="ex-cover" aria-hidden="true"><span className="bd-display">{text(lines, 'Titel')}</span><span>{text(lines, 'Schrijver')}</span></div>
      <div className="ex-shop-text">
        <h3 className="bd-display">{text(lines, 'Titel')}</h3>
        <p className="ex-sub">{text(lines, 'Ondertitel')}</p>
        <p className="ex-author">{text(lines, 'Schrijver')}</p>
        <p className="ex-flap">{text(lines, 'Flap')}</p>
        <ul aria-label="Trefwoorden">{pick(lines, 'Trefwoorden')[0]?.cells.map((k) => <li key={k}>{k}</li>)}</ul>
      </div>
      <Notes lines={inOrder(lines, 'AI-opgave', 'Geschrapt')} />
    </div>
  ),

  trading: (lines) => {
    const amount = (s: string) => Number(s.replace(/[^\d]/g, ''))
    const measured = rows(lines)
    const most = Math.max(...measured.map(({ cells }) => amount(cells[3])))
    return (
      <div className="ex-ledger">
        <p className="ex-question bd-heading">{text(lines, 'Vraag')}</p>
        <table>
          <caption className="sr-only">Uitkomst per regel</caption>
          <thead><tr><th scope="col">Regel</th><th scope="col">Trades</th><th scope="col">Kosten</th><th scope="col">Resultaat</th><th scope="col">Diepste daling</th></tr></thead>
          <tbody>
            {measured.map(({ cells: [rule, trades, cost, result, drop] }) => (
              <tr key={rule} style={{ '--cost': amount(cost) / most, '--loss': amount(result) / most } as CSSProperties}>
                <th scope="row">{rule}</th><td data-name="Trades">{trades}</td><td data-name="Kosten" className="ex-costbar">{cost}</td><td data-name="Resultaat" className="ex-lossbar">{result}</td><td data-name="Diepste daling">{drop}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Notes lines={inOrder(lines, 'Gelezen', 'Test', 'Stilgelegd', 'Beperking')} />
      </div>
    )
  },
}
