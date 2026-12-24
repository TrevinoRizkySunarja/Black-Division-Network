import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigationType } from 'react-router'
import { PageLink } from '../site/PageLink'
import { chooseMotion, useReducedMotion } from '../three/motion'
import { CONTENT, LAB_RULES } from './content'
import { ROLES, WORLDS, type World, type WorldKey } from './worlds'
import './world-page.css'

const asset = (key: WorldKey, file: string) => `${import.meta.env.BASE_URL}worlds/${key}/${file}`
const email = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? ''
const colours = (w: World) => ({ '--a': w.accent, '--l': w.light, '--len': Math.max(...w.word.split(' ').map((s) => s.length)) }) as CSSProperties

/** The last step belongs to a person. The chat answers known questions by itself, so its text differs. */
const YOU: Partial<Record<WorldKey, string>> = {
  chatbots: 'Bepaalt wat er in de kennisbank staat en keurt elke e-mail aan een klant goed.',
  trading: 'Leest het oordeel en beslist of de regel verder onderzocht wordt.',
}

/** One world in depth: what you get, how it goes, who works on it, an example, and how to start. */
export function WorldPage({ worldKey }: { worldKey: WorldKey }) {
  const at = WORLDS.findIndex((w) => w.key === worldKey)
  const world = WORLDS[at]
  const c = CONTENT[worldKey]
  const next = WORLDS[(at + 1) % WORLDS.length]
  const prev = WORLDS[(at - 1 + WORLDS.length) % WORLDS.length]
  const still = useReducedMotion()
  const title = useRef<HTMLHeadingElement>(null)
  const arrived = useNavigationType()
  const sale = world.forSale

  useEffect(() => {
    document.title = `${world.name} | Black Division`
    if (arrived === 'POP') return // a reload or the back button: the browser knows the place
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [world, arrived])

  return (
    <main className="wp" data-world={worldKey} style={colours(world)} key={worldKey}>
      <header className="wp-hero">
        <Scene world={worldKey} file="cover.webp" phone="cover-phone.webp" eager film={!still} />
        <p className="wp-word bd-display" aria-hidden="true">{world.word.split(' ').map((s) => <span key={s}>{s}</span>)}</p>
        <div className="wp-hero-text">
          <p className="wp-status">{c.status}</p>
          <h1 ref={title} tabIndex={-1} className="bd-display">{world.name}</h1>
          <p className="wp-line">{c.line}</p>
          <div className="wp-actions">
            {sale && <PageLink to="/#contact" className="wp-button">Plan een kennismaking</PageLink>}
            <button type="button" className="wp-quiet" onClick={() => chooseMotion(still)}>{still ? 'Met beweging bekijken' : 'Beweging stilzetten'}</button>
          </div>
        </div>
      </header>

      <section className="wp-intro" aria-label="Waar dit over gaat">
        <p>{c.intro}</p>
      </section>

      <section className="wp-get" aria-labelledby="wp-get">
        <h2 id="wp-get" className="bd-display">{sale ? 'Dit krijg je' : 'Dit legt het lab vast'}</h2>
        <ul>{c.get.map((g) => <li key={g}>{g}</li>)}</ul>
      </section>

      <section aria-labelledby="wp-steps">
        <h2 id="wp-steps" className="sr-only">Zo werkt het</h2>
        <ol className="wp-steps">
          {c.steps.map((s) => (
            <li key={s.title} className="wp-step" data-step={s.image}>
              <Scene world={worldKey} file={`step-${s.image}.webp`} />
              <div className="wp-step-text">
                <h3 className="bd-display">{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {!sale && <Lab />}

      <section className="wp-team" aria-labelledby="wp-team">
        <h2 id="wp-team" className="bd-display">{sale ? 'Eén opdracht, vijf paar ogen' : 'Eén regel, vijf paar ogen'}</h2>
        <p className="wp-lead">
          {worldKey === 'chatbots'
            ? 'Vijf AI-agents verdelen het werk. De eerste drie draaien bij elk chatbericht, de laatste twee helpen bij de kennisbank.'
            : sale
              ? 'Vijf AI-agents geven je opdracht aan elkaar door. Ze werken met wat jij aanlevert en zoeken niets op internet.'
              : 'Vijf AI-agents geven een regel aan elkaar door, van ruwe koers tot oordeel.'}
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
            <h3 className="bd-heading">{sale ? 'Jij' : 'De eigenaar'}</h3>
            <p>{YOU[worldKey] ?? 'Er gaat niets naar buiten zonder menselijk akkoord. Wij kijken het na, jij beslist.'}</p>
          </li>
        </ol>
      </section>

      <section className="wp-example" aria-labelledby="wp-example">
        <h2 id="wp-example" className="bd-heading">{c.example.title}</h2>
        <div data-testid="example"><Example world={worldKey} body={c.example.body} /></div>
      </section>

      <section className="wp-never" aria-labelledby="wp-never">
        <h2 id="wp-never" className="bd-heading">Wat we nooit doen</h2>
        <ul className="bd-heading">{c.never.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>

      <section className="wp-start" aria-labelledby="wp-start">
        <div>
          <h2 id="wp-start" className="bd-display">{worldKey === 'chatbots' ? 'Wat het kost' : sale ? 'Prijs na kennismaking' : 'Vragen over het lab?'}</h2>
          {worldKey === 'chatbots' ? (
            // same indicative prices as the home page (site/sections/Prices.tsx)
            <p className="wp-lead">Eenmalig € 250 tot € 500 voor de inrichting en € 49 tot € 99 per maand. Dit is indicatief en inclusief btw. Na de kennismaking krijg je een vaste prijs.</p>
          ) : (
            <p className="wp-lead">{sale ? 'Deze dienst is nieuw. We bespreken eerst wat je nodig hebt en noemen dan een vaste prijs. Pas daarna beslis je.' : 'Het lab is niet te koop en geeft geen advies. Wil je weten hoe een test is opgezet, stuur dan een bericht.'}</p>
          )}
          <div className="wp-actions">
            <PageLink to="/#contact" className="wp-button">{sale ? 'Plan een kennismaking' : 'Stuur een bericht'}</PageLink>
            {email && <a className="wp-quiet" href={`mailto:${email}?subject=${encodeURIComponent(world.name)}`}>{email}</a>}
          </div>
        </div>
        <div className="wp-need">
          <h3 className="bd-heading">{sale ? 'Neem dit mee' : 'Wat een eerlijke test nodig heeft'}</h3>
          <ul>{c.need.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      </section>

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

/** A full-width picture. Until its file exists (or when it fails) the stage stays lit in the colour of the world. */
function Scene({ world, file, phone, eager, film }: { world: WorldKey; file: string; phone?: string; eager?: boolean; film?: boolean }) {
  const [empty, setEmpty] = useState(false)
  const [noFilm, setNoFilm] = useState(false)
  return (
    <div className="wp-scene" data-empty={empty || undefined} aria-hidden="true">
      {!empty && (
        <picture>
          {phone && <source media="(max-width: 767px) and (orientation: portrait)" srcSet={asset(world, phone)} />}
          <img src={asset(world, file)} alt="" loading={eager ? undefined : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" onError={() => setEmpty(true)} />
        </picture>
      )}
      {film && !empty && !noFilm && <video src={asset(world, 'loop.mp4')} autoPlay muted loop playsInline tabIndex={-1} onError={() => setNoFilm(true)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ trading: how the lab looks at a price */

function Lab() {
  return (
    <section className="wp-lab" aria-labelledby="wp-lab">
      <h2 id="wp-lab" className="bd-display">Zes regels, elk met een gok erin</h2>
      <p className="wp-lead">Elke regel gaat uit van een idee over hoe koersen bewegen. Het lab test of dat idee na kosten overeind blijft.</p>
      <figure className="wp-candles">
        <svg viewBox="0 0 640 300" role="img" aria-label="Een stijgende candle: opent laag, sluit hoger, met een dunne lijn naar de hoogste en laagste prijs. Onderin een smalle rode band: de kosten die een trade eerst moet goedmaken.">
          <rect className="wp-cost" x="0" y="194" width="640" height="36" />
          <path className="wp-wick" d="M150 20V280" />
          <rect className="wp-body" x="105" y="70" width="90" height="160" rx="4" />
          <path className="wp-mark" d="M150 20h70M195 70h25M195 230l25 14M150 280h70" />
          <g className="wp-candle-text">
            <text x="230" y="26">hoogste</text>
            <text x="230" y="76">laatste</text>
            <text x="230" y="252">eerste</text>
            <text x="230" y="286">laagste</text>
            <text x="400" y="218">kosten: ongeveer 0,55%</text>
          </g>
        </svg>
        <figcaption>Eén candle, vier prijzen. Een trade die binnen de rode band blijft, heeft verlies gemaakt.</figcaption>
      </figure>
      <dl className="wp-rules">
        {LAB_RULES.map((r) => (
          <div key={r.name}>
            <dt className="bd-heading">{r.name}</dt>
            <dd>{r.rule}</dd>
            <dd className="wp-bet">De gok: {r.bet}</dd>
          </div>
        ))}
      </dl>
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
