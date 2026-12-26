import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiFetch, fieldErrors } from '../lib/api'
import { WORLDS } from '../worlds/worlds'
import { accentStyle } from './company/labels'
import { LEVEL_LABEL } from './company/levels'
import { LevelSelect } from './company/LevelSelect'
import { Legend } from './company/section/Legend'
import { leadsAll, ROLE_LABEL } from './roles'
import type { Level, Levels, Member as Access, Role } from './types'
import { Field, Notice, PageHeader } from './ui'
import './worlds.css'
import './company/section/section.css'

type Member = { id: number; name: string; email: string; role: Role }

const ROLE_HELP: Record<Role, string> = {
  viewer: 'leest de inbox, formulieren en rapporten',
  manager: 'keurt antwoorden goed, beheert formulieren en de kennisbank',
  director: 'manager + rapporten en voorstellen, en leidt elke afdeling',
  owner: 'alles, ook het team en de rollen',
}
const empty = { name: '', email: '', password: '', role: 'viewer' as Role }
/** Per person the level at every department. Null while it is not known. */
type Matrix = Record<number, Levels>

/** Team, roles, and what everybody may do per department (owner only; the API enforces it too). */
export function UsersPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [matrix, setMatrix] = useState<Matrix | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [form, setForm] = useState(empty)
  const [levels, setLevels] = useState<Levels>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<{ tone?: 'danger'; text: string } | null>(null)

  const load = useCallback(async () => {
    const people = await apiFetch<{ data: Member[] }>('/api/users')
    setMembers(people.data)
    // The levels are asked per department. If one does not come, the page says so instead of guessing.
    const lists = await Promise.all(WORLDS.map(async (w) => [w.key, (await apiFetch<{ data: Access[] }>(`/api/departments/${w.key}/access`)).data] as const)).catch(() => null)
    if (!lists) { setMatrix(null); return }
    const next: Matrix = {}
    for (const [key, list] of lists) for (const a of list) if (a.level) (next[a.user_id] ??= {})[key] = a.level
    setMatrix(next)
  }, [])
  useEffect(() => {
    load().catch(() => setNotice({ tone: 'danger', text: 'Het team laadt niet. Ververs de pagina om het opnieuw te proberen.' }))
  }, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    const chosen = Object.entries(levels).filter(([, level]) => level)
    try {
      await apiFetch('/api/users', { method: 'POST', json: { ...form, ...(!leadsAll(form.role) && chosen.length > 0 && { departments: Object.fromEntries(chosen) }) } })
      setForm(empty)
      setLevels({})
      setErrors({})
      setNotice({ text: 'Teamlid toegevoegd.' })
      await load()
    } catch (err) {
      const fields = fieldErrors(err)
      setErrors(fields)
      if (Object.keys(fields).length === 0) setNotice({ tone: 'danger', text: 'Toevoegen lukte niet. Probeer het opnieuw.' })
    }
  }

  async function changeRole(member: Member, role: Role) {
    try {
      await apiFetch(`/api/users/${member.id}`, { method: 'PATCH', json: { role } })
      const cleared = leadsAll(member.role) !== leadsAll(role)
      setNotice({ text: `${member.email} is nu ${ROLE_LABEL[role]}.${!cleared ? '' : leadsAll(role) ? ' Deze persoon leidt nu elke afdeling; de keuzes per afdeling zijn gewist.' : ' Per afdeling staat alles op geen toegang; kies hieronder waar deze persoon bij mag.'}` })
    } catch (err) {
      setNotice({ tone: 'danger', text: fieldErrors(err).role ?? 'Rol wijzigen lukte niet.' })
    }
    await load()
  }

  async function give(member: Member, key: string, name: string, level: Level | null) {
    const before = matrix?.[member.id]?.[key] ?? null
    const put = (value: Level | null) => setMatrix((now) => now && { ...now, [member.id]: { ...now[member.id], [key]: value ?? undefined } })
    put(level)
    try {
      await apiFetch(`/api/departments/${key}/access/${member.id}`, { method: 'PUT', json: { level } })
      setNotice({ text: `${member.name}, ${name}: ${level ? LEVEL_LABEL[level].toLowerCase() : 'geen toegang meer'}.` })
    } catch (err) {
      put(before)
      setNotice({ tone: 'danger', text: fieldErrors(err).level ?? `${member.name}, ${name}: bewaren lukte niet. Er is niets veranderd.` })
    }
  }

  const summary = (m: Member) => {
    const count = Object.values(matrix?.[m.id] ?? {}).filter(Boolean).length
    return count === 0 ? 'geen' : count === WORLDS.length ? 'alle' : `${count} van ${WORLDS.length}`
  }

  return (
    <section>
      <PageHeader label="Rechten en rollen" title="Team" sub="De rol geldt voor het hele bedrijf. Per afdeling kies je daarnaast wat iemand daar mag." />
      {notice && <Notice key={notice.text} tone={notice.tone}>{notice.text}</Notice>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-6">
          <div className="pt-rows">
            <table role="table" className="pt-table [&_td]:align-middle">
              <thead role="rowgroup"><tr role="row"><th role="columnheader">Naam</th><th role="columnheader">E-mail</th><th role="columnheader">Rol</th><th role="columnheader">Afdelingen</th></tr></thead>
              <tbody role="rowgroup">
                {members.map((m) => (
                  <Fragment key={m.id}>
                    <tr role="row">
                      <td role="cell" className="wide font-medium">{m.name}</td>
                      <td role="cell" className="wide break-all text-soft">{m.email}</td>
                      <td role="cell" className="wide">
                        <select aria-label={`Rol van ${m.email}`} className="p-input md:w-36" value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>
                          {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </td>
                      <td role="cell" className="wide">
                        {leadsAll(m.role) ? <span className="text-sm text-soft">leidt alle afdelingen</span>
                          : matrix ? (
                            <button type="button" className="p-button-ghost" aria-expanded={open === m.id} aria-controls={`levels-${m.id}`} onClick={() => setOpen(open === m.id ? null : m.id)}>
                              <span className="sr-only">Afdelingen van {m.name}: </span>{summary(m)}<span className="lg:hidden"> afdelingen</span>
                            </button>
                          ) : <span className="text-sm text-muted">onbekend</span>}
                      </td>
                    </tr>
                    {open === m.id && matrix && !leadsAll(m.role) && (
                      <tr role="row" id={`levels-${m.id}`}>
                        <td role="cell" colSpan={4} className="wide"><Grid of={m.name} levels={matrix[m.id] ?? {}} onChange={(key, name, level) => void give(m, key, name, level)} /></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <section aria-labelledby="roles-title">
              <h2 id="roles-title" className="p-label mb-3">Rollen</h2>
              <dl className="grid gap-3 text-sm">
                {Object.entries(ROLE_HELP).map(([role, help]) => (
                  <div key={role}><dt className="font-medium">{ROLE_LABEL[role as Role]}</dt><dd className="text-soft">{help}</dd></div>
                ))}
              </dl>
              <p className="mt-4 text-sm text-pretty text-muted">Wordt iemand directie of eigenaar, of juist niet meer, dan vervallen de keuzes per afdeling.</p>
            </section>
            <section aria-labelledby="levels-title">
              <h2 id="levels-title" className="p-label mb-3">Per afdeling</h2>
              <Legend />
            </section>
          </div>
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
          {leadsAll(form.role)
            ? <p className="text-sm text-soft">Met deze rol leidt iemand elke afdeling.</p>
            : (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-sm text-soft">Bij welke afdelingen mag deze persoon?</legend>
                <Grid narrow of="het nieuwe teamlid" levels={levels} onChange={(key, _, level) => setLevels({ ...levels, [key]: level ?? undefined })} />
                {errors.departments && <p role="alert" className="pt-error">{errors.departments}</p>}
                <p className="text-[0.8125rem] text-muted">Zonder keuze ziet deze persoon alle afdelingen met een slot.</p>
              </fieldset>
            )}
          <button type="submit" className="p-button">Toevoegen</button>
        </form>
      </div>
    </section>
  )
}

/** Nine departments with a level each. */
function Grid({ of, levels, narrow, onChange }: { of: string; levels: Levels; narrow?: boolean; onChange: (key: string, name: string, level: Level | null) => void }) {
  return (
    <ul role="list" className="ds-levels" data-narrow={narrow || undefined}>
      {WORLDS.map((w) => (
        <li key={w.key} style={accentStyle(w.key)}>
          <span className="wd-name">{w.name}</span>
          <LevelSelect label={`${w.name}, toegang van ${of}`} value={levels[w.key] ?? null} onChange={(level) => onChange(w.key, w.name, level)} />
        </li>
      ))}
    </ul>
  )
}
