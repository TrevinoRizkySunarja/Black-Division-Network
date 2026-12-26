import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, apiUpload, fieldErrors } from '../../../lib/api'
import type { Item, ItemKind } from '../../types'
import { Field, Notice } from '../../ui'
import { useAuth } from '../../auth'
import { keptWork, PUT_BACK, throwAway, useLeaveGuard } from '../../useLeaveGuard'
import { editPlace, EXTENSIONS, isWritten, KIND, LIMITS, webAddress, withFile, type NewItem } from './board'
import { sectionApi, useSection } from './section'

const KINDS: ItemKind[] = ['note', 'link', 'file']
const BAD_ADDRESS = 'Een adres begint met https:// of http://.'

function reason(err: unknown): Record<string, string> {
  const fields = fieldErrors(err)
  if (Object.keys(fields).length > 0) return fields
  if (err instanceof ApiError && err.status === 413) return { file: 'Dit bestand is te groot voor de server. Hooguit 8 MB per bestand.' }
  if (err instanceof ApiError && err.status === 403) return { form: 'Geen toegang: je mag op dit bord niets veranderen.' }
  if (err instanceof ApiError && err.body.message) return { form: err.body.message }
  return { form: 'Bewaren lukte niet. Wat je schreef staat er nog; probeer het opnieuw.' }
}

type AddProps = {
  draft: NewItem
  /** This was written earlier and is put back. */
  back: boolean
  onChange: (part: Partial<NewItem>) => void
  onBusy: (busy: boolean) => void
  /** `null` is cancelled. */
  onDone: (item: Item | null) => void
}

/** A new note, link or file, in the column where the button was. */
export function AddItem({ draft, back, onChange, onBusy, onDone }: AddProps) {
  const { department } = useSection()
  const { status, kind, title, body, url, file, problem } = draft
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [part, setPart] = useState<number | null>(null)
  const [busy, setSending] = useState(false)
  const setBusy = (on: boolean) => { setSending(on); onBusy(on) }
  const stop = useRef<AbortController | null>(null)
  useEffect(() => () => stop.current?.abort(), [])

  function choose(next: File | undefined) {
    if (!next) return
    setErrors({})
    onChange(withFile(draft, next))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const wrong: Record<string, string> = {}
    if (!title.trim()) wrong.title = 'Geef het een titel.'
    if (kind === 'link' && !webAddress(url.trim())) wrong.url = BAD_ADDRESS
    if (kind === 'file' && !file) wrong.file = problem ?? 'Kies eerst een bestand.'
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    setBusy(true)
    try {
      const path = sectionApi(department, '/items')
      const text = { kind, title: title.trim(), body: body.trim() || null }
      let res: { data: Item }
      if (kind === 'file' && file) {
        const data = new FormData()
        data.set('kind', kind)
        data.set('title', text.title)
        if (text.body) data.set('body', text.body)
        data.set('status', status)
        data.set('file', file)
        stop.current = new AbortController()
        setPart(0)
        res = await apiUpload<{ data: Item }>(path, data, setPart, stop.current.signal)
      } else {
        res = await apiFetch<{ data: Item }>(path, { method: 'POST', json: { ...text, ...(kind === 'link' && { url: url.trim() }), status } })
      }
      onBusy(false)
      onDone(res.data)
    } catch (err) {
      setPart(null)
      setBusy(false)
      setErrors(err instanceof DOMException && err.name === 'AbortError' ? { form: 'Uploaden gestopt.' }
        : kind === 'file' && err instanceof TypeError ? { form: 'De verbinding viel weg. Het bestand is niet bewaard; probeer het opnieuw.' } : reason(err))
    }
  }

  const percent = part === null ? 0 : Math.round(part * 100)
  return (
    <form data-new onSubmit={save} noValidate className="ds-item-form" aria-label="Nieuwe kaart" onKeyDown={(e) => { if (e.key === 'Escape' && !busy && !isWritten(draft)) onDone(null) }}>
      {back && <Notice>{PUT_BACK}</Notice>}
      <fieldset disabled={busy}>
        <legend className="sr-only">Soort</legend>
        <div className="ds-kinds">
          {KINDS.map((k) => (
            <label key={k} className="pt-chip">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { onChange({ kind: k, problem: undefined }); setErrors({}) }} />
              {KIND[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {kind === 'file' && (
        <div className="grid gap-1.5">
          <Field label="Bestand kiezen" error={problem ?? errors.file}>
            <input type="file" className="ds-file" accept={[...EXTENSIONS, 'jpeg'].map((e) => `.${e}`).join()} aria-describedby="file-limits" disabled={busy} onChange={(e) => choose(e.target.files?.[0])} />
          </Field>
          <p id="file-limits" className="text-[0.8125rem] text-muted">{LIMITS}</p>
          {file && <p className="text-[0.8125rem] [overflow-wrap:anywhere]">Klaar om te bewaren: {file.name}</p>}
        </div>
      )}
      <Field label="Titel" error={errors.title}>
        <input className="p-input" name="title" autoComplete="off" value={title} maxLength={160} disabled={busy} aria-invalid={!!errors.title} onChange={(e) => onChange({ title: e.target.value })} />
      </Field>
      {kind === 'link' && (
        <Field label="Adres" error={errors.url}>
          <input className="p-input" type="url" name="url" autoComplete="off" spellCheck={false} placeholder="https://" value={url} maxLength={2048} disabled={busy} aria-invalid={!!errors.url} onChange={(e) => onChange({ url: e.target.value })} />
        </Field>
      )}
      <Field label={kind === 'note' ? 'Tekst' : 'Toelichting (mag leeg)'} error={errors.body}>
        <textarea className="p-input min-h-24" name="body" value={body} maxLength={5000} disabled={busy} onChange={(e) => onChange({ body: e.target.value })} />
      </Field>
      {part !== null && (
        <div className="ds-progress">
          <div role="progressbar" aria-label="Uploaden" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ transform: `scaleX(${percent / 100})` }} /></div>
          <p>{percent < 100 ? `${percent} % verstuurd` : 'Verstuurd, de server kijkt het na…'}</p>
        </div>
      )}
      {errors.form && <p role="alert" className="pt-error">{errors.form}</p>}
      {errors.status && <p role="alert" className="pt-error">{errors.status}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="p-button" disabled={busy}>{busy ? 'Bezig…' : 'Zet op het bord'}</button>
        {part !== null && part < 1
          ? <button type="button" className="p-button-ghost" onClick={() => stop.current?.abort()}>Stop uploaden</button>
          : <button type="button" className="p-button-ghost" disabled={busy} onClick={() => { if (!isWritten(draft) || throwAway()) onDone(null) }}>Annuleer</button>}
      </div>
    </form>
  )
}

type Words = { title: string; body: string; url: string }
const wordsOf = (item: Item): Words => ({ title: item.title, body: item.body ?? '', url: item.url ?? '' })
/** The words of a card. The file itself does not change: that is a new card. */
export function EditItem({ item, onDone }: { item: Item; onDone: (item: Item | null) => void }) {
  const { department } = useSection()
  const place = editPlace(useAuth().user?.id, department, item.id)
  // Only what this person changed is kept and sent, so two people in different fields do not undo each other.
  const [kept] = useState(() => keptWork<Partial<Words>>(place))
  const [from] = useState(() => wordsOf(item))
  const [words, setWords] = useState<Words>({ ...from, ...kept })
  const { title, body, url } = words
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLFormElement>(null)
  useEffect(() => { if (!kept) first.current?.querySelector<HTMLInputElement>('input')?.focus() }, [kept])
  const mine = Object.fromEntries(Object.entries(words).filter(([key, value]) => value !== from[key as keyof Words])) as Partial<Words>
  const changed = Object.keys(mine).length > 0
  const forget = useLeaveGuard(place, changed ? mine : null)
  const change = (part: Partial<Words>) => setWords((now) => ({ ...now, ...part }))
  const done = (result: Item | null) => { forget(); onDone(result) }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!changed) return done(null)
    const wrong: Record<string, string> = {}
    if (!title.trim()) wrong.title = 'Geef het een titel.'
    if (mine.url !== undefined && !webAddress(url.trim())) wrong.url = BAD_ADDRESS
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    const json = { ...(mine.title !== undefined && { title: title.trim() }), ...(mine.body !== undefined && { body: body.trim() || null }), ...(mine.url !== undefined && { url: url.trim() }) }
    setBusy(true)
    try {
      const res = await apiFetch<{ data?: Item } | null>(sectionApi(department, `/items/${item.id}`), { method: 'PATCH', json })
      done(res?.data ?? { ...item, ...json })
    } catch (err) {
      setErrors(reason(err))
      setBusy(false)
    }
  }

  return (
    <form ref={first} onSubmit={save} noValidate className="grid gap-3" aria-label={`${item.title} bewerken`} onKeyDown={(e) => { if (e.key === 'Escape' && !changed) done(null) }}>
      {kept && <Notice>{PUT_BACK}</Notice>}
      <Field label="Titel" error={errors.title}>
        <input className="p-input" autoComplete="off" value={title} maxLength={160} readOnly={busy} aria-invalid={!!errors.title} onChange={(e) => change({ title: e.target.value })} />
      </Field>
      {item.kind === 'link' && (
        <Field label="Adres" error={errors.url}>
          <input className="p-input" type="url" autoComplete="off" spellCheck={false} value={url} maxLength={2048} readOnly={busy} aria-invalid={!!errors.url} onChange={(e) => change({ url: e.target.value })} />
        </Field>
      )}
      <Field label={item.kind === 'note' ? 'Tekst' : 'Toelichting (mag leeg)'} error={errors.body}>
        <textarea className="p-input min-h-24" value={body} maxLength={5000} readOnly={busy} onChange={(e) => change({ body: e.target.value })} />
      </Field>
      {errors.form && <p role="alert" className="pt-error">{errors.form}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="p-button" disabled={busy}>Bewaren</button>
        <button type="button" className="p-button-ghost" disabled={busy} onClick={() => { if (!changed || throwAway()) done(null) }}>Annuleer</button>
      </div>
    </form>
  )
}
