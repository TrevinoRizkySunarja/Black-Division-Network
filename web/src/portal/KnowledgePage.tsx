import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiFetch, fieldErrors } from '../lib/api'
import { useAuth } from './auth'
import type { Knowledge, Paginated } from './types'

const categories = { faq: 'FAQ', pricing: 'Prijzen', policy: 'Beleid', sop: 'Werkwijze', brand_voice: 'Toon', contract: 'Contract' } as const
const empty = { title: '', body: '', category: 'faq', is_active: true }

export function KnowledgePage() {
  const canEdit = useAuth().can('manage-knowledge')
  const [entries, setEntries] = useState<Knowledge[]>([])
  const [form, setForm] = useState<Omit<Knowledge, 'id'> & { id?: number }>(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})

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

  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <header><p className="p-label">Gedeeld geheugen</p><h1 className="mt-1 text-3xl font-bold">Kennisbank</h1><p className="mt-1 text-sm text-muted">De chatbot antwoordt alleen met wat hier staat.</p></header>
        {entries.map((k) => (
          <article key={k.id} className={`p-card ${k.is_active ? '' : 'opacity-60'}`}>
            <div className="flex justify-between gap-2">
              <p className="p-label">{categories[k.category as keyof typeof categories] ?? k.category}{k.is_active ? '' : ' · uit'}</p>
              {canEdit && <div className="flex gap-3 text-xs">
                <button type="button" className="text-signal hover:underline" onClick={() => setForm(k)}>Bewerk</button>
                <button type="button" className="text-danger hover:underline" onClick={() => remove(k.id)}>Verwijder</button>
              </div>}
            </div>
            <h3 className="mt-1 font-semibold">{k.title}</h3>
            <p className="mt-1 text-sm text-muted">{k.body}</p>
          </article>
        ))}
      </div>
      {canEdit && <form onSubmit={save} className="p-card h-fit space-y-3 lg:sticky lg:top-6" aria-label="Kennisitem">
        <p className="p-label">{form.id ? `Bewerk #${form.id}` : 'Nieuw item'}</p>
        <input className="p-input" placeholder="Titel" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} aria-label="Titel" />
        {errors.title && <p className="text-xs text-danger">{errors.title}</p>}
        <select className="p-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label="Categorie">
          {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <textarea className="p-input min-h-36" placeholder="Tekst" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-label="Tekst" />
        {errors.body && <p className="text-xs text-danger">{errors.body}</p>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Actief</label>
        <div className="flex gap-2">
          <button type="submit" className="p-button">Opslaan</button>
          {form.id && <button type="button" className="p-button-ghost" onClick={() => setForm(empty)}>Annuleer</button>}
        </div>
      </form>}
    </section>
  )
}
