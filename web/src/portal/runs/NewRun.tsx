import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { WorldKey } from '../../worlds/worlds'
import { ApiError, apiFetch, fieldErrors } from '../../lib/api'
import { useAuth } from '../auth'
import { accentStyle } from '../company/labels'
import type { Paginated, Run, RunRow } from '../types'
import { Field } from '../ui'
import { BRIEF_MAX, HINTS, RUN_WORLDS, TITLE_MAX, demoMessage, isUnknown } from './runs'

type Key = keyof typeof HINTS
const isKey = (key: WorldKey | string): key is Key => Object.hasOwn(HINTS, key)

type Props = {
  department: string
  /** In the section of a department there is nothing to choose. */
  fixed?: boolean
  onClose: () => void
}

/** The form for a new assignment. After a 201 the owner goes to the page where the team can be followed. */
export function NewRun({ department: preset, fixed = false, onClose }: Props) {
  const { may } = useAuth()
  const navigate = useNavigate()
  // "Nieuwe opdracht met deze tekst" on an old assignment brings its words along.
  const text = useLocation().state as { title?: string; brief?: string } | null
  const [department, setDepartment] = useState<Key | null>(isKey(preset) && may(preset, 'edit') ? preset : null)
  const [title, setTitle] = useState(text?.title ?? '')
  const [brief, setBrief] = useState(text?.brief ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const hint = useId()

  useEffect(() => { heading.current?.focus() }, [])

  const newest = async () => (await apiFetch<Paginated<RunRow>>(`/api/team-runs?department=${department}&page=1`)).data

  /** The answer got lost: look whether the list has a new one with this text, whatever became of it. */
  async function lookUp(before: Set<string>) {
    try {
      const found = (await newest()).find((r) => !before.has(r.uuid) && r.title === title.trim() && r.brief === brief.trim())
      if (found) {
        void navigate(`/portal/runs/${found.uuid}`, { state: { said: 'De verbinding viel even weg, maar je opdracht is aangekomen.' } })
        return
      }
      setError('De verbinding viel weg en je opdracht is niet aangekomen. Er is niets gestart. Probeer het opnieuw.')
    } catch {
      setError('De verbinding viel weg. We weten niet of je opdracht is aangekomen. Kijk eerst in de lijst hieronder voordat je hem opnieuw start.')
    }
  }

  async function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const missing = {
      ...(department ? {} : { department: 'Kies een afdeling.' }),
      ...(title.trim() ? {} : { title: 'Geef de opdracht een titel.' }),
      ...(brief.trim() ? {} : { brief: 'Schrijf wat het team moet doen.' }),
    }
    setErrors(missing)
    setError(null)
    const first = Object.keys(missing)[0]
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[name='${first}']`)?.focus()
      return
    }
    setBusy(true)
    // What is there now, so an older assignment with the same text is never taken for this one.
    let before = new Set<string>()
    try {
      before = new Set((await newest()).map((r) => r.uuid))
    } catch (err) {
      setError(isUnknown(err) ? 'Geen verbinding met de server. Er is niets gestart; probeer het opnieuw.' : 'Starten lukte niet. Er is niets gestart; probeer het opnieuw.')
      setBusy(false)
      return
    }
    try {
      const { data } = await apiFetch<{ data: Run }>('/api/team-runs', { method: 'POST', json: { department, title: title.trim(), brief: brief.trim() } })
      void navigate(`/portal/runs/${data.uuid}`)
    } catch (err) {
      const fields = fieldErrors(err)
      if (demoMessage(err)) setError(demoMessage(err))
      else if (err instanceof ApiError && err.status === 422) {
        setErrors(fields)
        if (!fields.department && !fields.title && !fields.brief) setError(Object.values(fields)[0] ?? err.body.message ?? 'Deze opdracht kan zo niet starten.')
      } else if (err instanceof ApiError && err.status === 429) setError('Je kunt 10 opdrachten per uur starten. Deze is niet gestart; probeer het later opnieuw.')
      else if (err instanceof ApiError && err.status === 403) setError('Geen toegang: je mag bij deze afdeling geen opdrachten starten.')
      else if (isUnknown(err)) await lookUp(before)
      else setError('Starten lukte niet. Er is niets gestart; probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void start(e)} noValidate aria-labelledby={`${hint}-title`} className="p-card pt-key bd-page-in grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id={`${hint}-title`} ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none!">Nieuwe opdracht</h2>
        <button type="button" className="pt-quiet -mr-3" onClick={onClose}>Sluiten</button>
      </div>

      {!fixed && <fieldset className="grid gap-2" aria-describedby={errors.department ? `${hint}-department` : undefined}>
        <legend className="mb-2 text-sm text-soft">Welke afdeling?</legend>
        <div className="wd-pick">
          {RUN_WORLDS.filter((w) => may(w.key, 'edit')).map((w) => (
            <label key={w.key} style={accentStyle(w.key)}>
              <input
                type="radio" name="department" value={w.key} checked={department === w.key}
                onChange={() => { setDepartment(w.key as Key); setErrors(({ department: _gone, ...rest }) => rest) }}
              />
              <span>{w.name}</span>
            </label>
          ))}
        </div>
      </fieldset>}
      {errors.department && (
        <p id={`${hint}-department`} role="alert" className="pt-error -mt-3">
          {errors.department} {department && <Link to={`/portal/company/${department}/team`} className="underline underline-offset-4">Bekijk het team</Link>}
        </p>
      )}

      <Field label="Titel" error={errors.title}>
        <input name="title" className="p-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} aria-invalid={!!errors.title} />
      </Field>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <Field label="Wat moet het team doen?" error={errors.brief}>
            <textarea
              name="brief" className="p-input min-h-56 leading-relaxed" value={brief} onChange={(e) => setBrief(e.target.value)}
              maxLength={BRIEF_MAX} aria-invalid={!!errors.brief} aria-describedby={`${hint}-hint`}
            />
          </Field>
          <p className="pt-meta mt-1.5 text-right">{brief.length} / {BRIEF_MAX}</p>
        </div>
        <div id={`${hint}-hint`} className="order-first grid content-start gap-3 text-sm lg:order-none lg:pt-7" style={department ? accentStyle(department) : undefined}>
          {department ? (
            <>
              <p className="font-medium">Zet erin:</p>
              <ul className="wd-hints">{HINTS[department].map((h) => <li key={h}>{h}</li>)}</ul>
            </>
          ) : <p className="text-muted">Kies een afdeling, dan zie je wat er in een goede opdracht staat.</p>}
          <p className="text-pretty text-muted">Het team leest alleen deze tekst en de kennisbank. Het kan niet op internet en vraagt niets na.</p>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-pretty text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <button type="submit" className="p-button" disabled={busy}>{busy ? 'Bezig met starten…' : 'Start het team'}</button>
        <p className="text-[0.8125rem] text-muted">Het resultaat is een concept. Er gaat niets naar buiten.</p>
      </div>
    </form>
  )
}
