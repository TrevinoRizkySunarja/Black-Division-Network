import { useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../../../lib/api'
import { useAuth } from '../../auth'
import { Markdown } from '../../Markdown'
import { formatTime, type DepartmentDetail, type Handbook as Text } from '../../types'
import { Field, Notice } from '../../ui'
import { keptWork, useLeaveGuard } from '../../useLeaveGuard'
import { reaches } from '../levels'
import { sectionApi, useSection } from './section'

const MAX = 20_000

/** How this department works. Everyone reads it; who leads the department writes it, with the result next to it. */
export function Handbook() {
  const { department, data, level, update } = useSection()
  const place = `handbook:${useAuth().user?.id}:${department}`
  const { handbook } = data
  const [draft, setDraft] = useState<string | null>(() => (reaches(level, 'lead') ? keptWork<string>(place) : null))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  /** Somebody else saved while this one was being written: their text, to put next to it. */
  const [theirs, setTheirs] = useState<Text | null>(null)
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const was = useRef(draft !== null)
  const writing = draft !== null
  useLeaveGuard(place, writing && draft !== (handbook?.body ?? '') ? draft : null)

  // Into the text when it opens, back to the button when it closes.
  useEffect(() => {
    if (writing === was.current) return
    was.current = writing
    if (writing) field.current?.focus()
    else button.current?.focus()
  }, [writing])

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const res = await apiFetch<{ handbook: Text }>(sectionApi(department, '/handbook'), { method: 'PUT', json: { body: draft, updated_at: handbook?.updated_at ?? null } })
      update((d) => ({ ...d, handbook: res.handbook }))
      setDraft(null)
      setTheirs(null)
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        try {
          const now = (await apiFetch<DepartmentDetail>(sectionApi(department))).handbook
          // From here on this text is written over theirs, knowingly.
          update((d) => ({ ...d, handbook: now }))
          setTheirs(now)
          setBusy(false)
          return
        } catch {
          // the message below
        }
      }
      setError(fieldErrors(err).body ?? (err instanceof ApiError && err.status === 403 ? 'Geen toegang: alleen wie deze afdeling leidt, schrijft het handboek.' : 'Bewaren lukte niet. Je tekst staat er nog; probeer het opnieuw.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="handbook-title" className="ds-handbook">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="handbook-title" className="text-xl font-semibold">Handboek</h2>
          {handbook?.updated_at && (
            <p className="text-[0.8125rem] text-muted">bijgewerkt {formatTime(handbook.updated_at)}{handbook.updated_by && ` door ${handbook.updated_by}`}</p>
          )}
        </div>
        {reaches(level, 'lead') && !writing && (
          <button ref={button} type="button" className="p-button-ghost" onClick={() => { setSaved(false); setDraft(handbook?.body ?? '') }}>Handboek bewerken</button>
        )}
      </div>
      {saved && <Notice>Handboek bewaard.</Notice>}
      {writing ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
          {theirs && (
            <div role="alert" className="pt-notice grid gap-3" data-tone="warn">
              <p><strong>{theirs.updated_by ?? 'Iemand anders'}</strong> heeft het handboek intussen bewaard. Jouw tekst staat er nog. Neem over wat je nodig hebt; als je nu bewaart, vervangt jouw tekst de andere.</p>
              <details>
                <summary className="min-h-11 cursor-pointer content-center font-medium">De andere tekst lezen</summary>
                <div className="max-h-80 overflow-y-auto pt-2"><Markdown source={theirs.body} level={3} /></div>
              </details>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <Field label="Tekst van het handboek" error={error ?? undefined}>
                <textarea
                  ref={field} className="p-input min-h-[28rem] font-mono text-sm! leading-relaxed" value={draft} maxLength={MAX}
                  onChange={(e) => setDraft(e.target.value)} aria-describedby="handbook-help"
                />
              </Field>
              <p id="handbook-help" className="flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>## voor een kopje, - voor een punt, **vet** voor nadruk.</span>
                <span className="pt-meta">{draft.length} / {MAX}</span>
              </p>
            </div>
            <section aria-label="Voorbeeld" className="p-card max-h-[34rem] overflow-y-auto" tabIndex={0}>
              {draft.trim() ? <Markdown source={draft} level={3} /> : <p className="text-sm text-muted">Hier zie je hoe het eruitziet.</p>}
            </section>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="p-button" disabled={busy || !draft.trim()}>{busy ? 'Bezig…' : theirs ? 'Toch mijn tekst bewaren' : 'Handboek bewaren'}</button>
            <button type="button" className="p-button-ghost" disabled={busy} onClick={() => { setDraft(null); setError(null); setTheirs(null) }}>Annuleer</button>
          </div>
        </form>
      ) : handbook?.body.trim() ? (
        <div className="ds-paper"><Markdown source={handbook.body} level={3} /></div>
      ) : (
        <p className="pt-rows pt-empty">Er is nog geen handboek{reaches(level, 'lead') ? '. Schrijf op hoe deze afdeling werkt en waar ze stopt.' : ' voor deze afdeling.'}</p>
      )}
    </section>
  )
}
