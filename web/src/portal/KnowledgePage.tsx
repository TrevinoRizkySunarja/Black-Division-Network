import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { apiFetch, fieldErrors } from '../lib/api'
import { prefersReducedMotion } from '../three/motion'
import { useAuth } from './auth'
import type { Knowledge, Paginated } from './types'
import { Field, PageHeader, Tag } from './ui'

const categories = { faq: 'FAQ', pricing: 'Prijzen', policy: 'Beleid', sop: 'Werkwijze', brand_voice: 'Toon', contract: 'Contract' } as const
const empty = { title: '', body: '', category: 'faq', is_active: true }

export function KnowledgePage() {
  const canEdit = useAuth().can('manage-knowledge')
  const [entries, setEntries] = useState<Knowledge[]>([])
  const [form, setForm] = useState<Omit<Knowledge, 'id'> & { id?: number }>(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const editor = useRef<HTMLFormElement>(null)

  const load = useCallback(() => apiFetch<Paginated<Knowledge>>('/api/knowledge').then((r) => setEntries(r.data)), [])
  useEffect(() => {
    void load()
  }, [load])

  async function save(e: FormEvent) {
    e.preventDefault()
    const { id, ...json } = form
    try {
      await apiFetch(id ? `/api/knowledge/${id}` : '/api/knowledge', { method: id ? 'PUT' : 'POST', json })
      setForm(empty)
      setErrors({})
      await load()
    } catch (err) {
      setErrors(fieldErrors(err))
    }
  }

  async function remove(id: number) {
    if (!window.confirm('Dit item verwijderen? De agents gebruiken het daarna niet meer.')) return
    await apiFetch(`/api/knowledge/${id}`, { method: 'DELETE' })
    await load()
  }

  /** On a phone the form stands under the list, so it has to come into view. */
  function edit(entry: Knowledge) {
    setForm(entry)
    const title = editor.current?.querySelector('input')
    title?.focus({ preventScroll: true })
    editor.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }

  return (
    <section>
      <PageHeader label="Gedeeld geheugen" title="Kennisbank" sub="De chatbot antwoordt alleen met wat hier staat." />
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 ${canEdit ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <ul className={`self-start ${entries.length > 0 ? 'pt-rows' : ''}`}>
          {entries.map((k) => (
            <li key={k.id} aria-current={form.id === k.id || undefined} className="grid gap-x-4 px-4 py-4 aria-current:bg-signal-dim sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="flex flex-wrap gap-x-3 text-[0.8125rem] text-muted">
                  {categories[k.category as keyof typeof categories] ?? k.category}
                  {!k.is_active && <Tag tone="muted">uit</Tag>}
                </p>
                <h2 className={`mt-0.5 font-semibold break-words ${k.is_active ? '' : 'text-muted'}`}>{k.title}</h2>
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
        {canEdit && (
          <form ref={editor} onSubmit={save} className="p-card grid h-fit gap-4 lg:sticky lg:top-[calc(var(--pt-bar)+1rem)]" aria-label="Kennisitem">
            <h2 className="p-label">{form.id ? `Bewerk #${form.id}` : 'Nieuw item'}</h2>
            <Field label="Titel" error={errors.title}>
              <input className="p-input" name="title" autoComplete="off" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} aria-invalid={!!errors.title} />
            </Field>
            <Field label="Categorie">
              <select className="p-input" name="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Tekst" error={errors.body}>
              <textarea className="p-input min-h-36 leading-relaxed" name="body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-invalid={!!errors.body} />
            </Field>
            <label className="flex min-h-(--pt-tap) items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-signal" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Actief</label>
            <div className="flex gap-2">
              <button type="submit" className="p-button flex-1">Opslaan</button>
              {form.id && <button type="button" className="p-button-ghost" onClick={() => setForm(empty)}>Annuleer</button>}
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
