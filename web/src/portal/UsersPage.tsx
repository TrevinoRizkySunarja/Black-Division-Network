import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiFetch, fieldErrors } from '../lib/api'
import type { Role } from './types'

type Member = { id: number; name: string; email: string; role: Role }

export const ROLE_LABEL: Record<Role, string> = { viewer: 'Kijker', manager: 'Manager', director: 'Directie', owner: 'Eigenaar' }
const ROLE_HELP: Record<Role, string> = {
  viewer: 'leest alles, kan niets versturen',
  manager: 'keurt goed en beheert de kennisbank',
  director: 'manager + rapporten maken',
  owner: 'alles, ook het team en de rollen',
}
const empty = { name: '', email: '', password: '', role: 'viewer' as Role }

/** Team and roles (owner only; the API enforces it too). */
export function UsersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(() => apiFetch<{ data: Member[] }>('/api/users').then((r) => setMembers(r.data)), [])
  useEffect(() => {
    void load()
  }, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    try {
      await apiFetch('/api/users', { method: 'POST', json: form })
      setForm(empty)
      setErrors({})
      setNotice('Teamlid toegevoegd.')
      await load()
    } catch (err) {
      setErrors(fieldErrors(err))
    }
  }

  async function changeRole(member: Member, role: Role) {
    try {
      await apiFetch(`/api/users/${member.id}`, { method: 'PATCH', json: { role } })
      setNotice(`${member.email} is nu ${ROLE_LABEL[role]}.`)
    } catch (err) {
      setNotice(fieldErrors(err).role ?? 'Rol wijzigen lukte niet.')
    }
    await load()
  }

  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <header>
          <p className="p-label">Rechten en rollen</p>
          <h1 className="mt-1 text-3xl font-bold">Team</h1>
        </header>
        {notice && <p role="status" className="rounded-md border border-line bg-raised px-3 py-2 text-sm">{notice}</p>}
        <div className="overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel text-muted"><tr><th className="p-3">Naam</th><th className="p-3">E-mail</th><th className="p-3">Rol</th></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="p-3">{m.name}</td>
                  <td className="p-3 font-mono text-xs">{m.email}</td>
                  <td className="p-3">
                    <select aria-label={`Rol van ${m.email}`} className="p-input w-40" value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>
                      {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="space-y-1 text-sm text-muted">
          {Object.entries(ROLE_HELP).map(([role, help]) => <li key={role}><span className="font-mono text-text">{ROLE_LABEL[role as Role]}</span>: {help}</li>)}
        </ul>
      </div>
      <form onSubmit={add} className="p-card h-fit space-y-3" aria-label="Teamlid toevoegen">
        <p className="p-label">Teamlid toevoegen</p>
        <label className="block space-y-1"><span className="text-sm text-muted">Naam</span><input className="p-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} /></label>
        {errors.name && <p className="text-xs text-danger">{errors.name}</p>}
        <label className="block space-y-1"><span className="text-sm text-muted">E-mail</span><input className="p-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        {errors.email && <p className="text-xs text-danger">{errors.email}</p>}
        <label className="block space-y-1"><span className="text-sm text-muted">Tijdelijk wachtwoord</span><input className="p-input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        {errors.password && <p className="text-xs text-danger">{errors.password}</p>}
        <label className="block space-y-1"><span className="text-sm text-muted">Rol</span>
          <select className="p-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted">Minimaal 12 tekens met letters en cijfers.</p>
        <button type="submit" className="p-button w-full">Toevoegen</button>
      </form>
    </section>
  )
}
