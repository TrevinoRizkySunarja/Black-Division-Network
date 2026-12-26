import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { apiFetch, fieldErrors } from '../../../lib/api'
import { useAuth } from '../../auth'
import { ROLE_LABEL } from '../../roles'
import type { Level, Member } from '../../types'
import { Loading, Notice, TabHead } from '../../ui'
import { LEVEL_LABEL } from '../levels'
import { LevelSelect } from '../LevelSelect'
import { Legend } from './Legend'
import { sectionApi, sectionPath, useSection } from './section'

type State = { kind: 'busy' | 'saved' | 'failed'; text: string }

/** Who may do what here. A choice is saved at once, and says so on its own row. */
export function AccessTab() {
  const { department, name } = useSection()
  const { user, can } = useAuth()
  const handsOut = user?.role === 'owner' || user?.role === 'director'
  const [members, setMembers] = useState<Member[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [state, setState] = useState<Record<number, State>>({})

  const load = useCallback(() => apiFetch<{ data: Member[] }>(sectionApi(department, '/access')).then((r) => { setMembers(r.data); setFailed(false) }, () => setFailed(true)), [department])
  useEffect(() => { if (handsOut) void load() }, [load, handsOut])
  if (!handsOut) return <Navigate to={sectionPath(department)} replace />

  async function give(member: Member, level: Level | null) {
    const put = (value: Level | null) => setMembers((now) => now?.map((m) => (m.user_id === member.user_id ? { ...m, level: value } : m)) ?? null)
    const say = (next: State) => setState((now) => ({ ...now, [member.user_id]: next }))
    put(level)
    say({ kind: 'busy', text: 'Bewaren…' })
    try {
      await apiFetch(sectionApi(department, `/access/${member.user_id}`), { method: 'PUT', json: { level } })
      say({ kind: 'saved', text: level ? `Bewaard: ${LEVEL_LABEL[level].toLowerCase()}` : 'Bewaard: geen toegang meer' })
    } catch (err) {
      put(member.level)
      say({ kind: 'failed', text: fieldErrors(err).level ?? 'Bewaren lukte niet. Er is niets veranderd.' })
    }
  }

  const fixed = members?.filter((m) => m.fixed) ?? []
  const others = members?.filter((m) => !m.fixed) ?? []
  return (
    <>
      <TabHead title="Toegang" sub={`Wie kan bij ${name}, en wat mag die persoon hier. Een keuze geldt meteen.`} />
      {failed && (
        <div className="flex flex-wrap items-center gap-3">
          <Notice tone="danger">De lijst laadt niet.</Notice>
          <button type="button" className="p-button-ghost" onClick={() => void load()}>Opnieuw proberen</button>
        </div>
      )}
      {!members && !failed && <Loading />}
      {members && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <ul role="list" className="pt-rows self-start">
            {others.map((m) => (
              <li key={m.user_id} aria-label={m.name} className="ds-person">
                <Who member={m} />
                <LevelSelect label={`Toegang van ${m.name}`} value={m.level} disabled={state[m.user_id]?.kind === 'busy'} onChange={(level) => void give(m, level)} />
                <p role="status" className="ds-person-said" data-kind={state[m.user_id]?.kind}>{state[m.user_id]?.text}</p>
              </li>
            ))}
            {others.length === 0 && (
              <li className="pt-empty">
                Er is nog niemand om toegang te geven. {can('manage-users') ? <Link to="/portal/team" className="underline underline-offset-4">Voeg een teamlid toe</Link> : 'De eigenaar kan teamleden toevoegen.'}
              </li>
            )}
            {fixed.map((m) => (
              <li key={m.user_id} aria-label={m.name} className="ds-person">
                <Who member={m} />
                <p className="text-[0.9375rem]">{LEVEL_LABEL.lead}<span className="block text-[0.8125rem] text-muted">hoort bij de rol</span></p>
              </li>
            ))}
          </ul>
          <Legend />
        </div>
      )}
    </>
  )
}

const Who = ({ member: m }: { member: Member }) => (
  <div className="min-w-0">
    <p className="font-medium [overflow-wrap:anywhere]">{m.name}</p>
    <p className="text-[0.8125rem] text-muted [overflow-wrap:anywhere]">{ROLE_LABEL[m.role]}{m.email && `, ${m.email}`}</p>
  </div>
)
