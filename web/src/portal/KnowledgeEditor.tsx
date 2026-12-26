import { useRef, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../lib/api'
import { prefersReducedMotion } from '../three/motion'
import { useAuth } from './auth'
import type { Knowledge } from './types'
import { Field, Notice, Tag } from './ui'
import { keptWork, PUT_BACK, throwAway, useLeaveGuard } from './useLeaveGuard'

const categories = { faq: 'FAQ', pricing: 'Prijzen', policy: 'Beleid', sop: 'Werkwijze', brand_voice: 'Toon', contract: 'Contract' } as const
export const categoryName = (key: string) => categories[key as keyof typeof categories] ?? key

type Entry = Omit<Knowledge, 'id'> & { id?: number }
/** What is in the form, and the entry it started from. */
type Work = { form: Entry; from: Entry }
const sameWords = (a: Entry, b: Entry) => a.title === b.title && a.body === b.body && a.category === b.category && a.is_active === b.is_active

type Props = {
  entries: Knowledge[]
  /** Without this the list is only there to read. */
  canEdit: boolean
  /** The key of the department these belong to; leave it out for general knowledge. */
  department?: string
  onChanged: () => Promise<unknown>
  headings?: 'h2' | 'h3'
}

/** Knowledge as a list with its form next to it: the general page and the section of a department share it. */
export function KnowledgeEditor({ entries, canEdit, department, onChanged, headings: H = 'h2' }: Props) {
  const place = `knowledge:${useAuth().user?.id}:${department ?? ''}`
  const empty: Entry = { title: '', body: '', category: department ? 'sop' : 'faq', is_active: true }
  const [kept] = useState(() => (canEdit ? keptWork<Work>(place) : null))
  const [work, setWork] = useState<Work>(kept ?? { form: empty, from: empty })
  const [back, setBack] = useState(kept !== null)
  const [busy, setBusy] = useState(false)
  const { form } = work
  const dirty = !sameWords(form, work.from)
  const forget = useLeaveGuard(place, canEdit && dirty ? work : null)
  const change = (part: Partial<Entry>) => setWork((now) => ({ ...now, form: { ...now.form, ...part } }))
  const start = (entry: Entry) => { forget(); setBack(false); setWork({ form: entry, from: entry }) }
  const [errors, setErrors] = useState<Record<string, string>>({})
  const editor = useRef<HTMLFormElement>(null)

  const failed = (err: unknown) => {
    const fields = fieldErrors(err)
    setErrors(Object.keys(fields).length > 0 ? fields
      : { form: err instanceof ApiError && err.status !== 500 && err.status !== 403 && err.body.message ? err.body.message : err instanceof ApiError && err.status === 403 ? 'Geen toegang: je mag deze kennis niet veranderen.' : 'Bewaren lukte niet. Probeer het opnieuw.' })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const sent = form
    const { id, title, body, category, is_active } = sent
    setBusy(true)
    try {
      const res = await apiFetch<{ data?: Knowledge } | null>(id ? `/api/knowledge/${id}` : '/api/knowledge', { method: id ? 'PUT' : 'POST', json: { title, body, category, is_active, ...(department && { department }) } })
      forget()
      setBack(false)
      setErrors({})
      // What was typed while this was on its way stays in the form, as a change to what is now saved.
      const saved = { ...sent, ...res?.data }
      setWork((now) => (sameWords(now.form, sent) || !saved.id ? { form: empty, from: empty } : { form: { ...now.form, id: saved.id }, from: saved }))
    } catch (err) {
      failed(err)
      return
    } finally {
      setBusy(false)
    }
    await onChanged().catch(() => setErrors({ form: 'Bewaard, maar de lijst laadt niet opnieuw. Ververs de pagina.' }))
  }

  async function remove(id: number) {
    const open = form.id === id
    if (!window.confirm(`Dit item verwijderen? De agents gebruiken het daarna niet meer.${open && dirty ? ' Ook wat je er net bij schreef verdwijnt.' : ''}`)) return
    try {
      await apiFetch(`/api/knowledge/${id}`, { method: 'DELETE' })
      if (open) start(empty)
      setErrors({})
      await onChanged()
    } catch (err) {
      failed(err)
    }
  }

  /** On a phone the form stands under the list, so it has to come into view. */
  function edit(entry: Knowledge) {
    if (entry.id !== form.id || !dirty) {
      if (dirty && !throwAway()) return
      start(entry)
      setErrors({})
    }
    const title = editor.current?.querySelector('input')
    title?.focus({ preventScroll: true })
    editor.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 ${canEdit ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
      <div className="grid content-start gap-3">
        {errors.form && <Notice tone="danger">{errors.form}</Notice>}
        {entries.length === 0 && department && <p className="pt-rows pt-empty">Deze afdeling heeft nog geen eigen kennis.</p>}
        <ul className={`self-start ${entries.length > 0 ? 'pt-rows' : ''}`}>
          {entries.map((k) => (
            <li key={k.id} aria-current={form.id === k.id || undefined} className="grid gap-x-4 px-4 py-4 aria-current:bg-signal-dim sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="flex flex-wrap gap-x-3 text-[0.8125rem] text-muted">
                  {categoryName(k.category)}
                  {!k.is_active && <Tag tone="muted">uit</Tag>}
                </p>
                <H className={`mt-0.5 font-semibold break-words ${k.is_active ? '' : 'text-muted'}`}>{k.title}</H>
                <p className="mt-1 text-[0.9375rem] break-words whitespace-pre-line text-soft">{k.body}</p>
              </div>
              {canEdit && (
                <div className="-ml-3 flex sm:m-0 sm:self-start">
                  <button type="button" className="pt-quiet" disabled={busy} aria-label={`Bewerk ${k.title}`} onClick={() => edit(k)}>Bewerk</button>
                  <button type="button" className="pt-quiet" data-tone="danger" disabled={busy} aria-label={`Verwijder ${k.title}`} onClick={() => remove(k.id)}>Verwijder</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      {canEdit && (
        <form ref={editor} onSubmit={save} className="p-card grid h-fit gap-4 lg:sticky lg:top-[calc(var(--pt-bar)+1rem)]" aria-label="Kennisitem">
          <H className="p-label">{form.id ? `Bewerk #${form.id}` : 'Nieuw item'}</H>
          {back && <Notice>{PUT_BACK}</Notice>}
          <Field label="Titel" error={errors.title}>
            <input className="p-input" name="title" autoComplete="off" value={form.title} onChange={(e) => change({ title: e.target.value })} maxLength={200} aria-invalid={!!errors.title} />
          </Field>
          <Field label="Categorie">
            <select className="p-input" name="category" value={form.category} onChange={(e) => change({ category: e.target.value })}>
              {/* The team of a department reads all its knowledge, so a contract is not offered there. */}
              {Object.entries(categories).filter(([value]) => !department || value !== 'contract' || form.category === value).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Tekst" error={errors.body}>
            <textarea className="p-input min-h-36 leading-relaxed" name="body" value={form.body} maxLength={10000} onChange={(e) => change({ body: e.target.value })} aria-invalid={!!errors.body} />
          </Field>
          <label className="flex min-h-(--pt-tap) items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-signal" checked={form.is_active} onChange={(e) => change({ is_active: e.target.checked })} /> Actief</label>
          <div className="flex gap-2">
            <button type="submit" className="p-button flex-1" disabled={busy}>{busy ? 'Bezig…' : 'Opslaan'}</button>
            {form.id && <button type="button" className="p-button-ghost" disabled={busy} onClick={() => { if (!dirty || throwAway()) { start(empty); setErrors({}) } }}>Annuleer</button>}
          </div>
        </form>
      )}
    </div>
  )
}
