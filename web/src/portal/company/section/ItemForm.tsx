import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, apiUpload, fieldErrors } from '../../../lib/api'
import type { Item, ItemKind, ItemStatus } from '../../types'
import { Field } from '../../ui'
import { useAuth } from '../../auth'
import { useLeaveGuard } from '../../useLeaveGuard'
import { EXTENSIONS, fileProblem, KIND, LIMITS, webAddress } from './board'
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

/** A new note, link or file, in the column where the button was. `onDone(null)` is cancelled. */
export function AddItem({ status, file: dropped, onDone }: { status: ItemStatus; file?: File; onDone: (item: Item | null) => void }) {
  const { department } = useSection()
  const { user } = useAuth()
  const [kind, setKind] = useState<ItemKind>(dropped ? 'file' : 'note')
  const [title, setTitle] = useState(dropped ? withoutExtension(dropped.name) : '')
  const [body, setBody] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(dropped && !fileProblem(dropped) ? dropped : null)
  const [errors, setErrors] = useState<Record<string, string>>(() => problemOf(dropped))
  const [part, setPart] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const stop = useRef<AbortController | null>(null)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { form.current?.querySelector<HTMLInputElement>('input[name="title"]')?.focus() }, [])
  useEffect(() => () => stop.current?.abort(), [])
  useLeaveGuard(`item:${user?.id}:${department}:new`, title || body || url || file ? { title, body, url } : null)

  function choose(next: File | undefined) {
    if (!next) return
    const wrong = fileProblem(next)
    setErrors(wrong ? { file: wrong } : {})
    setFile(wrong ? null : next)
    if (!wrong && (!title || (file && title === withoutExtension(file.name)))) setTitle(withoutExtension(next.name))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const wrong: Record<string, string> = {}
    if (!title.trim()) wrong.title = 'Geef het een titel.'
    if (kind === 'link' && !webAddress(url.trim())) wrong.url = BAD_ADDRESS
    if (kind === 'file' && !file) wrong.file = errors.file ?? 'Kies eerst een bestand.'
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
    <form ref={form} onSubmit={save} noValidate className="ds-item-form" aria-label="Nieuwe kaart" onKeyDown={(e) => { if (e.key === 'Escape' && !busy && !title && !body && !url && !file) onDone(null) }}>
      <fieldset disabled={busy}>
        <legend className="sr-only">Soort</legend>
        <div className="ds-kinds">
          {KINDS.map((k) => (
            <label key={k} className="pt-chip">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setErrors({}) }} />
              {KIND[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {kind === 'file' && (
        <div className="grid gap-1.5">
          <Field label="Bestand kiezen" error={errors.file}>
            <input type="file" className="ds-file" accept={[...EXTENSIONS, 'jpeg'].map((e) => `.${e}`).join()} aria-describedby="file-limits" disabled={busy} onChange={(e) => choose(e.target.files?.[0])} />
          </Field>
          <p id="file-limits" className="text-[0.8125rem] text-muted">{LIMITS}</p>
          {dropped && file === dropped && <p className="text-[0.8125rem] [overflow-wrap:anywhere]">Klaar om te bewaren: {file.name}</p>}
        </div>
      )}
      <Field label="Titel" error={errors.title}>
        <input className="p-input" name="title" autoComplete="off" value={title} maxLength={160} disabled={busy} aria-invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      {kind === 'link' && (
        <Field label="Adres" error={errors.url}>
          <input className="p-input" type="url" name="url" autoComplete="off" spellCheck={false} placeholder="https://" value={url} maxLength={2048} disabled={busy} aria-invalid={!!errors.url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
      )}
      <Field label={kind === 'note' ? 'Tekst' : 'Toelichting (mag leeg)'} error={errors.body}>
        <textarea className="p-input min-h-24" name="body" value={body} maxLength={5000} disabled={busy} onChange={(e) => setBody(e.target.value)} />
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
          : <button type="button" className="p-button-ghost" disabled={busy} onClick={() => onDone(null)}>Annuleer</button>}
      </div>
    </form>
  )
}

/** The words of a card. The file itself does not change: that is a new card. */
export function EditItem({ item, onDone }: { item: Item; onDone: (item: Item | null) => void }) {
  const { department } = useSection()
  const { user } = useAuth()
  const [title, setTitle] = useState(item.title)
  const [body, setBody] = useState(item.body ?? '')
  const [url, setUrl] = useState(item.url ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLFormElement>(null)
  useEffect(() => { first.current?.querySelector<HTMLInputElement>('input')?.focus() }, [])
  const changed = title !== item.title || body !== (item.body ?? '') || url !== (item.url ?? '')
  useLeaveGuard(`item:${user?.id}:${department}:${item.id}`, changed ? { title, body, url } : null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const wrong: Record<string, string> = {}
    if (!title.trim()) wrong.title = 'Geef het een titel.'
    if (item.kind === 'link' && !webAddress(url.trim())) wrong.url = BAD_ADDRESS
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    const json = { title: title.trim(), body: body.trim() || null, ...(item.kind === 'link' && { url: url.trim() }) }
    setBusy(true)
    try {
      const res = await apiFetch<{ data?: Item } | null>(sectionApi(department, `/items/${item.id}`), { method: 'PATCH', json })
      onDone(res?.data ?? { ...item, ...json })
    } catch (err) {
      setErrors(reason(err))
      setBusy(false)
    }
  }

  return (
    <form ref={first} onSubmit={save} noValidate className="grid gap-3" aria-label={`${item.title} bewerken`} onKeyDown={(e) => { if (e.key === 'Escape' && !changed) onDone(null) }}>
      <Field label="Titel" error={errors.title}>
        <input className="p-input" autoComplete="off" value={title} maxLength={160} aria-invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      {item.kind === 'link' && (
        <Field label="Adres" error={errors.url}>
          <input className="p-input" type="url" autoComplete="off" spellCheck={false} value={url} maxLength={2048} aria-invalid={!!errors.url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
      )}
      <Field label={item.kind === 'note' ? 'Tekst' : 'Toelichting (mag leeg)'} error={errors.body}>
        <textarea className="p-input min-h-24" value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} />
      </Field>
      {errors.form && <p role="alert" className="pt-error">{errors.form}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="p-button" disabled={busy}>Bewaren</button>
        <button type="button" className="p-button-ghost" disabled={busy} onClick={() => onDone(null)}>Annuleer</button>
      </div>
    </form>
  )
}

const problemOf = (file?: File): Record<string, string> => { const wrong = file && fileProblem(file); return wrong ? { file: wrong } : {} }
const withoutExtension = (name: string) => name.replace(/\.[^.]+$/, '').slice(0, 160)
