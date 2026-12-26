import { useCallback, useDeferredValue, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../../../lib/api'
import { CONTENT } from '../../../worlds/content'
import { builtInText, type Text } from '../../../worlds/text'
import { WorldPreview } from '../../../worlds/WorldPreview'
import { WORLDS, type WorldKey } from '../../../worlds/worlds'
import { prefersReducedMotion } from '../../../three/motion'
import { useAuth } from '../../auth'
import { Icon } from '../../icons'
import { formatTime, type SitePage } from '../../types'
import { Loading, Notice, TabHead } from '../../ui'
import { keptWork, PUT_BACK, useLeaveGuard } from '../../useLeaveGuard'
import { DISCLAIMER } from '../labels'
import { reaches } from '../levels'
import { sectionApi, useSection } from './section'
import { changes, emptyParts, LIST, MAX, same, tidy, type Change, type ListKey } from './siteText'

const demo = import.meta.env.VITE_STATIC_DEMO === '1'
const isWorld = (key: string): key is WorldKey => WORLDS.some((w) => w.key === key)

/** The text of this department's page on the website, with the real page next to it. */
export default function WebsiteTab() {
  const { department } = useSection()
  const [page, setPage] = useState<SitePage | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => apiFetch<SitePage>(sectionApi(department, '/page')).then((p) => { setPage(p); setFailed(false) }, () => setFailed(true)), [department])
  useEffect(() => { void load() }, [load])

  if (!isWorld(department)) return <p className="pt-rows pt-empty">Deze afdeling heeft geen eigen pagina op de website.</p>
  if (failed && !page) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Notice tone="danger">De tekst laadt niet.</Notice>
        <button type="button" className="p-button-ghost" onClick={() => void load()}>Opnieuw proberen</button>
      </div>
    )
  }
  if (!page) return <Loading tall />
  return <Editor world={department} page={page} onPage={setPage} />
}

type Kept = { text: Text; version: number }

function Editor({ world, page, onPage }: { world: WorldKey; page: SitePage; onPage: (page: SitePage) => void }) {
  const { department, level, update } = useSection()
  const { user } = useAuth()
  const canEdit = reaches(level, 'edit')
  const canPublish = reaches(level, 'lead')
  const place = `website:${user?.id}:${department}`

  const builtIn = builtInText(world)
  const online = page.published ?? builtIn
  const saved = page.draft ?? online
  const [kept] = useState(() => (canEdit ? keptWork<Kept>(place) : null))
  const [text, setText] = useState<Text>(kept?.text ?? saved)
  /** The version this text started from. The server refuses a save on top of one that is newer. */
  const [version, setVersion] = useState(kept?.version ?? page.version)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ tone?: 'danger'; text: string } | null>(kept ? { text: PUT_BACK } : null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<'publish' | 'revert' | null>(null)
  /** Somebody else saved in between. Their text is in `page`, this one's is still in the fields. */
  const [conflict, setConflict] = useState(false)
  const [side, setSide] = useState<'text' | 'page'>('text')
  const preview = useRef<HTMLDivElement>(null)
  const shown = useDeferredValue(text)

  const dirty = !same(text, saved)
  const waiting = !same(tidy(text), online)
  const forget = useLeaveGuard(place, canEdit && dirty ? ({ text, version } satisfies Kept) : null)

  function take(next: SitePage) {
    forget()
    onPage(next)
    setVersion(next.version)
    setConflict(false)
    update((d) => ({ ...d, page: next.draft || next.published ? { published_at: next.published_at, has_draft: next.draft !== null } : null }))
  }

  /** Runs one step with the server; false when it did not work. Nothing that was typed is ever thrown away here. */
  async function attempt(step: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    setMessage(null)
    try {
      await step()
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        try {
          onPage(await apiFetch<SitePage>(sectionApi(department, '/page')))
          setConflict(true)
        } catch {
          setMessage({ tone: 'danger', text: 'Iemand anders heeft intussen bewaard, en de nieuwste tekst laadt niet. Jouw tekst staat er nog; probeer het opnieuw.' })
        }
      } else {
        const fields = fieldErrors(err)
        setErrors(fields)
        setMessage({
          tone: 'danger',
          text: Object.keys(fields).length > 0 ? (fields.text ?? 'Nog niet bewaard. Kijk bij de velden met een melding.')
            : err instanceof ApiError && err.status === 403 ? 'Geen toegang: je mag dit bij deze afdeling niet doen. Jouw tekst staat er nog.'
              : 'Dat lukte niet. Jouw tekst staat er nog; probeer het opnieuw.',
        })
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  const put = (from: number) => apiFetch<SitePage>(sectionApi(department, '/page'), { method: 'PUT', json: { text: tidy(text), version: from } })

  function valid() {
    const wrong = emptyParts(text)
    setErrors(wrong)
    if (Object.keys(wrong).length === 0) return true
    setMessage({ tone: 'danger', text: 'Nog niet bewaard. Kijk bij de velden met een melding.' })
    setSide('text')
    return false
  }

  async function save(from = version) {
    if (!valid()) return
    await attempt(async () => {
      const next = await put(from)
      take(next)
      setText(next.draft ?? next.published ?? builtIn)
      setMessage({ text: 'Concept bewaard. De website is nog niet veranderd.' })
    })
  }

  async function publish() {
    const done = await attempt(async () => {
      // What is on the screen is what goes online, also when it was not saved yet.
      let from = version
      if (dirty || page.draft === null) {
        const draft = await put(version)
        take(draft)
        setText(draft.draft ?? text)
        from = draft.version
      }
      const next = await apiFetch<SitePage>(sectionApi(department, '/page/publish'), { method: 'POST', json: { version: from } })
      take(next)
      setText(next.published ?? builtIn)
      setMessage({ text: demo ? 'In deze testversie staat hij nu als online, tot je de pagina ververst. De website is niet veranderd.' : 'Gepubliceerd. Bezoekers van de website zien deze tekst binnen een minuut.' })
    })
    setAsking(null)
    return done
  }

  async function revert() {
    await attempt(async () => {
      const next = await apiFetch<SitePage>(sectionApi(department, '/page/revert'), { method: 'POST', json: { version } })
      take(next)
      setText(next.draft ?? next.published ?? builtIn)
      setErrors({})
      setMessage({ text: 'De website heeft weer de tekst waar hij mee gemaakt is.' })
    })
    setAsking(null)
  }

  /** The part that is being written comes into view in the page next to it. */
  const show = (selector: string) => {
    const box = preview.current
    const part = box?.querySelector(selector)
    if (!box || !part) return
    const top = part.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 24
    box.scrollTo?.({ top, behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }

  const own = page.published !== null
  return (
    <div className="ds-site" data-side={side}>
      <TabHead title="Website" sub={canEdit ? 'De tekst op de pagina van deze afdeling. Bewaar een concept zo vaak je wilt; de website verandert pas als iemand publiceert.' : 'De tekst op de pagina van deze afdeling.'}>
        <p className="ds-online">
          {own && page.published_at ? <>Online sinds {formatTime(page.published_at)}{page.published_by && ` door ${page.published_by}`}</> : 'Online staat de basistekst van de site'}
          {page.draft && <span>Er ligt een concept klaar</span>}
        </p>
      </TabHead>
      <p role="note" className="ds-quiet">De versie van de site op GitHub Pages volgt het portaal niet. Die toont altijd de basistekst, tot de site op eigen hosting staat.</p>

      {message && <Notice key={message.text} tone={message.tone}>{message.text}</Notice>}
      {conflict && (
        <section role="alert" aria-labelledby="conflict-title" className="p-card grid gap-4" data-tone="warn">
          <div>
            <h3 id="conflict-title" className="text-lg font-semibold">Iemand anders heeft intussen bewaard</h3>
            <p className="text-soft">Jouw tekst staat nog in de velden. Dit is het verschil met wat er nu is bewaard.</p>
          </div>
          <Changes list={changes(saved, tidy(text))} was="Bewaard door de ander" now="Van jou" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="p-button" disabled={busy} onClick={() => void save(page.version)}>Mijn tekst bewaren</button>
            <button type="button" className="p-button-ghost" disabled={busy} onClick={() => { setText(saved); setVersion(page.version); setConflict(false); setErrors({}) }}>De andere tekst overnemen</button>
          </div>
        </section>
      )}

      <div role="group" aria-label="Weergave" className="ds-side">
        <button type="button" className="pt-chip" aria-pressed={side === 'text'} onClick={() => setSide('text')}>Tekst</button>
        <button type="button" className="pt-chip" aria-pressed={side === 'page'} onClick={() => setSide('page')}>Pagina</button>
      </div>

      <div className="ds-split">
        <div className="ds-fields">
          {canEdit
            ? <Fields text={text} errors={errors} busy={busy} onShow={show} onChange={(next) => { setText(next); setErrors({}) }} />
            : <p className="ds-quiet">Je kijkt hier mee. Wie meewerkt kan de tekst aanpassen.</p>}
          <Fixed world={world} />
        </div>
        <div className="ds-preview">
          <p className="ds-preview-head"><span>Zo ziet de pagina eruit</span>{canEdit && waiting && <span className="text-warn">nog niet online</span>}</p>
          <div ref={preview} role="region" aria-label="Voorbeeld van de pagina" tabIndex={0}>
            <WorldPreview worldKey={world} text={shown} />
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="ds-actions">
          <p role="status" className="min-w-0 flex-1 text-sm text-soft">{busy ? 'Bezig…' : dirty ? 'Nog niet bewaard' : page.draft ? 'Concept bewaard, nog niet online' : 'Alles is bewaard'}</p>
          {canPublish && (own || page.draft) && <button type="button" className="pt-quiet" disabled={busy} onClick={() => setAsking('revert')}>Terug naar de basistekst</button>}
          <button type="button" className="p-button-ghost" disabled={busy || !dirty || conflict} onClick={() => void save()}>Concept bewaren</button>
          {canPublish && <button type="button" className="p-button" disabled={busy || !waiting || conflict} onClick={() => { if (valid()) setAsking('publish') }}>Publiceren</button>}
        </div>
      )}
      {asking === 'publish' && (
        <Confirm title="Dit verandert er op de website" action="Zet online" busy={busy} onYes={() => void publish()} onNo={() => setAsking(null)}>
          <Changes list={changes(online, tidy(text))} was="Nu online" now="Wordt" />
        </Confirm>
      )}
      {asking === 'revert' && (
        <Confirm title="Terug naar de basistekst?" action="Ja, zet terug" busy={busy} onYes={() => void revert()} onNo={() => setAsking(null)}>
          <p className="text-soft">De website krijgt weer de tekst waar hij mee gemaakt is. {page.draft || dirty ? 'Ook het concept verdwijnt.' : ''} De server bewaart de weggehaalde tekst, maar je zet hem niet zelf terug vanuit het portaal.</p>
          {!same(online, builtIn) && <Changes list={changes(online, builtIn)} was="Nu online" now="Wordt" />}
        </Confirm>
      )}
    </div>
  )
}

/* ---- the fields ---- */

/** `busy`: the fields wait while the server answers, because its answer replaces what is in them. */
type FieldsProps = { text: Text; errors: Record<string, string>; busy: boolean; onChange: (text: Text) => void; onShow: (selector: string) => void }

function Fields({ text, errors, busy, onChange, onShow }: FieldsProps) {
  const box = useRef<HTMLDivElement>(null)
  const lines = (key: ListKey) => {
    const { min, max, label } = LIST[key]
    const list = text[key]
    const change = (next: string[]) => onChange({ ...text, [key]: next })
    const focusAt = (n: number) => requestAnimationFrame(() => box.current?.querySelectorAll<HTMLElement>(`[data-list="${key}"] textarea`)[n]?.focus())
    return (
      <Group title={label} help={`${min} tot ${max} regels`} show={`.wp-${key}`} onShow={onShow}>
        <ol role="list" className="grid gap-3" data-list={key}>
          {list.map((line, i) => (
            <li key={i} className="ds-line-row">
              <Counted busy={busy} label={`${label}, regel ${i + 1}`} value={line} max={MAX[key]} error={errors[`text.${key}.${i}`]} onChange={(v) => change(list.map((l, n) => (n === i ? v : l)))} />
              {list.length > min && (
                <button type="button" className="ds-icon" disabled={busy} aria-label={`Haal regel ${i + 1} weg: ${label}`} onClick={() => { change(list.filter((_, n) => n !== i)); focusAt(Math.max(0, i - 1)) }}><Icon name="close" size={18} /></button>
              )}
            </li>
          ))}
        </ol>
        {list.length < max && <button type="button" className="p-button-ghost justify-self-start" disabled={busy} onClick={() => { change([...list, '']); focusAt(list.length) }}>Regel erbij<span className="sr-only">: {label}</span></button>}
      </Group>
    )
  }
  return (
    <div ref={box} className="grid gap-8">
      <Group title="Bovenaan" show=".wp-hero" onShow={onShow}>
        <Counted busy={busy} label="Eerste zin" value={text.line} max={MAX.line} error={errors['text.line']} onChange={(line) => onChange({ ...text, line })} />
      </Group>
      <Group title="Waar het over gaat" show=".wp-intro" onShow={onShow}>
        <Counted busy={busy} label="Inleiding" value={text.intro} max={MAX.intro} rows={5} error={errors['text.intro']} onChange={(intro) => onChange({ ...text, intro })} />
        {text.facts.map((fact, i) => (
          <Counted key={i} busy={busy} label={`Feit ${i + 1}`} value={fact} max={MAX.fact} error={errors[`text.facts.${i}`]} onChange={(v) => onChange({ ...text, facts: text.facts.map((f, n) => (n === i ? v : f)) as Text['facts'] })} />
        ))}
      </Group>
      {lines('get')}
      <Group title="Zo werkt het" help="drie stappen" show=".wp-steps" onShow={onShow}>
        {text.steps.map((step, i) => {
          const change = (part: Partial<typeof step>) => onChange({ ...text, steps: text.steps.map((s, n) => (n === i ? { ...s, ...part } : s)) as Text['steps'] })
          return (
            <div key={i} className="grid gap-3" onFocus={(e) => { e.stopPropagation(); onShow(`.wp-step[data-step="${i + 1}"]`) }}>
              <Counted busy={busy} label={`Stap ${i + 1}, titel`} value={step.title} max={MAX.stepTitle} error={errors[`text.steps.${i}.title`]} onChange={(title) => change({ title })} />
              <Counted busy={busy} label={`Stap ${i + 1}, tekst`} value={step.text} max={MAX.stepText} rows={5} error={errors[`text.steps.${i}.text`]} onChange={(t) => change({ text: t })} />
            </div>
          )
        })}
      </Group>
      {lines('need')}
    </div>
  )
}

function Group({ title, help, show, onShow, children }: { title: string; help?: string; show: string; onShow: (selector: string) => void; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-4" onFocus={() => onShow(show)}>
      <h3 id={id} className="flex flex-wrap items-baseline gap-x-3 text-lg font-semibold">{title}{help && <span className="text-[0.8125rem] font-normal text-muted">{help}</span>}</h3>
      {children}
    </section>
  )
}

/** One line on the page is one line here: Enter would only make a hole in the layout. */
const noEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') e.preventDefault() }

function Counted({ label, value, max, rows = 2, error, busy, onChange }: { label: string; value: string; max: number; rows?: number; error?: string; busy: boolean; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="grid min-w-0 flex-1 gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <label htmlFor={id} className="text-soft">{label}</label>
        <span id={`${id}-count`} className="pt-meta" data-full={value.length >= max || undefined}><span className="sr-only">Tekens: </span>{value.length} / {max}</span>
      </div>
      <textarea
        id={id} className="p-input ds-grow" rows={rows} maxLength={max} value={value} readOnly={busy} aria-invalid={!!error} aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}`}
        onKeyDown={noEnter} onChange={(e) => onChange(e.target.value.replace(/\s*[\r\n]+\s*/g, ' '))}
      />
      {error && <p id={`${id}-error`} className="pt-error">{error}</p>}
    </div>
  )
}

/** What the site promises or the law asks. Shown with the reason, so nobody goes looking for the field. */
function Fixed({ world }: { world: WorldKey }) {
  const { status, never, example } = CONTENT[world]
  return (
    <section aria-labelledby="fixed-title" className="grid gap-3">
      <div>
        <h3 id="fixed-title" className="flex items-center gap-2 text-lg font-semibold"><Icon name="lock" size={18} />Ligt vast</h3>
        <p className="text-sm text-pretty text-soft">Dit staat ook op de pagina, maar verandert niet vanuit het portaal.</p>
      </div>
      <dl className="pt-rows ds-fixed">
        <div><dt>Status</dt><dd>{status}</dd><dd>Wat we beloven te leveren moet kloppen met wat er draait.</dd></div>
        <div><dt>Wat we nooit doen</dt><dd><ul className="list-disc pl-4">{never.map((n) => <li key={n}>{n}</li>)}</ul></dd><dd>Dit zijn beloften aan klanten, en soms de wet.</dd></div>
        <div><dt>Prijzen</dt><dd>Zoals ze op de pagina staan.</dd><dd>Een prijs op de site bindt je. Hij verandert alleen samen met de prijslijst.</dd></div>
        <div><dt>Voorbeeld</dt><dd>{example.title}</dd><dd>Verzonnen, en zo aangeduid. Een echt bedrijf mag hier niet per ongeluk in komen.</dd></div>
        {world === 'trading' && <div><dt>Waarschuwing</dt><dd>{DISCLAIMER}</dd><dd>Zonder deze zin zou het op beleggingsadvies lijken.</dd></div>}
      </dl>
    </section>
  )
}

/* ---- asking first ---- */

function Changes({ list, was, now }: { list: Change[]; was: string; now: string }) {
  if (list.length === 0) return <p className="text-soft">Geen verschil in de tekst.</p>
  const lines = (part: string[]) => part.length === 0 ? <p className="text-muted">niets</p> : part.map((line, i) => <p key={i}>{line || 'leeg'}</p>)
  return (
    <ul role="list" className="ds-changes">
      {list.map((c) => (
        <li key={c.label}>
          <h4>{c.label}</h4>
          <div><span>{was}</span>{lines(c.was)}</div>
          <div data-new><span>{now}</span>{lines(c.now)}</div>
        </li>
      ))}
    </ul>
  )
}

function Confirm({ title, action, busy, onYes, onNo, children }: { title: string; action: string; busy: boolean; onYes: () => void; onNo: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const no = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    const el = dialog.current
    const before = document.activeElement
    if (typeof el?.showModal === 'function') el.showModal()
    else el?.setAttribute('open', '')
    no.current?.focus() // a dialog picks its first stop, and that is the list you scroll
    return () => { if (before instanceof HTMLElement) before.focus() }
  }, [])
  return (
    <dialog ref={dialog} role="alertdialog" aria-labelledby={id} className="ds-confirm" onCancel={(e) => { e.preventDefault(); if (!busy) onNo() }}>
      <h3 id={id} className="text-xl font-semibold">{title}</h3>
      <div className="ds-confirm-body" tabIndex={0}>{children}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="p-button" disabled={busy} onClick={onYes}>{busy ? 'Bezig…' : action}</button>
        <button ref={no} type="button" className="p-button-ghost" disabled={busy} onClick={onNo}>Annuleer</button>
      </div>
    </dialog>
  )
}
