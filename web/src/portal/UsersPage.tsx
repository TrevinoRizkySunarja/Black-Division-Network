import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiFetch, fieldErrors } from '../lib/api'
import type { Role } from './types'
import { Field, Notice, PageHeader } from './ui'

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
    <section>
      <PageHeader label="Rechten en rollen" title="Team" />
      {notice && <Notice key={notice}>{notice}</Notice>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid content-start gap-6">
          <div className="pt-rows">
            <table role="table" className="pt-table [&_td]:align-middle">
              <thead role="rowgroup"><tr role="row"><th role="columnheader">Naam</th><th role="columnheader">E-mail</th><th role="columnheader">Rol</th></tr></thead>
              <tbody role="rowgroup">
                {members.map((m) => (
                  <tr key={m.id} role="row">
                    <td role="cell" className="wide font-medium">{m.name}</td>
                    <td role="cell" className="wide break-all text-soft">{m.email}</td>
                    <td role="cell" className="wide">
                      <select aria-label={`Rol van ${m.email}`} className="p-input md:w-40" value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>
                        {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
            {Object.entries(ROLE_HELP).map(([role, help]) => (
              <div key={role} className="sm:contents"><dt className="font-medium">{ROLE_LABEL[role as Role]}</dt><dd className="text-soft">{help}</dd></div>
            ))}
          </dl>
        </div>
        <form onSubmit={add} className="p-card grid h-fit gap-4" aria-label="Teamlid toevoegen">
          <h2 className="p-label">Teamlid toevoegen</h2>
          <Field label="Naam" error={errors.name}><input className="p-input" name="name" autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} /></Field>
          <Field label="E-mail" error={errors.email}><input className="p-input" type="email" name="email" autoComplete="off" spellCheck={false} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Tijdelijk wachtwoord" error={errors.password}><input className="p-input" type="password" autoComplete="new-password" aria-describedby="password-rule" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <p id="password-rule" className="-mt-2 text-[0.8125rem] text-muted">Minimaal 12 tekens met letters en cijfers.</p>
          <Field label="Rol">
            <select className="p-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <button type="submit" className="p-button">Toevoegen</button>
        </form>
      </div>
    </section>
  )
}
