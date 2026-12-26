import { useRef, useState, type FormEvent } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../lib/api'
import { prefersReducedMotion } from '../three/motion'
import type { Knowledge } from './types'
import { Field, Notice, Tag } from './ui'

const categories = { faq: 'FAQ', pricing: 'Prijzen', policy: 'Beleid', sop: 'Werkwijze', brand_voice: 'Toon', contract: 'Contract' } as const
export const categoryName = (key: string) => categories[key as keyof typeof categories] ?? key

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
  const empty = { title: '', body: '', category: department ? 'sop' : 'faq', is_active: true }
  const [form, setForm] = useState<Omit<Knowledge, 'id'> & { id?: number }>(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const editor = useRef<HTMLFormElement>(null)

  const failed = (err: unknown) => {
    const fields = fieldErrors(err)
    setErrors(Object.keys(fields).length > 0 ? fields
      : { form: err instanceof ApiError && err.status !== 500 && err.status !== 403 && err.body.message ? err.body.message : err instanceof ApiError && err.status === 403 ? 'Geen toegang: je mag deze kennis niet veranderen.' : 'Bewaren lukte niet. Probeer het opnieuw.' })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const { id, title, body, category, is_active } = form
    try {
      await apiFetch(id ? `/api/knowledge/${id}` : '/api/knowledge', { method: id ? 'PUT' : 'POST', json: { title, body, category, is_active, ...(department && { department }) } })
      setForm(empty)
      setErrors({})
      await onChanged()
    } catch (err) {
      failed(err)
    }
  }

  async function remove(id: number) {
    if (!window.confirm('Dit item verwijderen? De agents gebruiken het daarna niet meer.')) return
    try {
      await apiFetch(`/api/knowledge/${id}`, { method: 'DELETE' })
      if (form.id === id) setForm(empty)
      setErrors({})
      await onChanged()
    } catch (err) {
      failed(err)
    }
  }

  /** On a phone the form stands under the list, so it has to come into view. */
  function edit(entry: Knowledge) {
    setForm(entry)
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
                  <button type="button" className="pt-quiet" aria-label={`Bewerk ${k.title}`} onClick={() => edit(k)}>Bewerk</button>
                  <button type="button" className="pt-quiet" data-tone="danger" aria-label={`Verwijder ${k.title}`} onClick={() => remove(k.id)}>Verwijder</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      {canEdit && (
        <form ref={editor} onSubmit={save} className="p-card grid h-fit gap-4 lg:sticky lg:top-[calc(var(--pt-bar)+1rem)]" aria-label="Kennisitem">
          <H className="p-label">{form.id ? `Bewerk #${form.id}` : 'Nieuw item'}</H>
          <Field label="Titel" error={errors.title}>
            <input className="p-input" name="title" autoComplete="off" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} aria-invalid={!!errors.title} />
          </Field>
          <Field label="Categorie">
            <select className="p-input" name="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {/* The team of a department reads all its knowledge, so a contract is not offered there. */}
              {Object.entries(categories).filter(([value]) => !department || value !== 'contract' || form.category === value).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Tekst" error={errors.body}>
            <textarea className="p-input min-h-36 leading-relaxed" name="body" value={form.body} maxLength={10000} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-invalid={!!errors.body} />
          </Field>
          <label className="flex min-h-(--pt-tap) items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-signal" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Actief</label>
          <div className="flex gap-2">
            <button type="submit" className="p-button flex-1">Opslaan</button>
            {form.id && <button type="button" className="p-button-ghost" onClick={() => setForm(empty)}>Annuleer</button>}
          </div>
        </form>
      )}
    </div>
  )
}
