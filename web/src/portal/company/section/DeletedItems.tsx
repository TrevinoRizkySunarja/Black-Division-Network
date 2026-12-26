import { useEffect, useState } from 'react'
import { apiFetch } from '../../../lib/api'
import { Icon } from '../../icons'
import { formatTime, type DeletedItem, type Item } from '../../types'
import { Loading, Notice } from '../../ui'
import { COLUMN, KIND } from './board'
import { sectionApi, useSection } from './section'

/** What left the board in the last 30 days, with a way back. It is only read when somebody opens it, and again when `changes` goes up. */
export function DeletedItems({ changes, onRestore }: { changes: number; onRestore: (item: Item) => Promise<string | null> }) {
  const { department } = useSection()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<DeletedItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    let gone = false
    apiFetch<{ data: DeletedItem[] }>(sectionApi(department, '/items?deleted=1'))
      .then((r) => { if (!gone) setItems(r.data) })
      .catch(() => { if (!gone) setError('De lijst laadt niet. Klap hem dicht en weer open om het opnieuw te proberen.') })
    return () => { gone = true }
  }, [open, changes, department])

  async function putBack(item: DeletedItem) {
    setBusy(item.id)
    setError(await onRestore(item))
    setBusy(null)
  }

  return (
    <details className="ds-fold pt-rows mt-6" onToggle={(e) => { setError(null); setOpen(e.currentTarget.open) }}>
      <summary><span>Verwijderd</span><span className="text-[0.8125rem] font-normal text-muted">{open ? 'Verberg' : 'Toon'}</span></summary>
      <div className="grid gap-3 px-4 pt-3 pb-4">
        {error && <Notice tone="danger">{error}</Notice>}
        {!items && !error && <Loading />}
        {items?.length === 0 && <p className="text-sm text-muted">Er is de laatste 30 dagen niets verwijderd.</p>}
        {items && items.length > 0 && (
          <>
            <p className="text-sm text-muted">Kaarten blijven hier 30 dagen staan. Daarna zijn ze echt weg.{items.length >= 100 && ' Je ziet de laatste 100.'}</p>
            <ul role="list" className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="text-muted" title={KIND[item.kind]}><Icon name={item.kind} size={18} /></span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-medium [overflow-wrap:anywhere]">{item.title}</p>
                    <p className="text-[0.8125rem] text-muted">{COLUMN[item.status]}, weg sinds <time dateTime={item.deleted_at}>{formatTime(item.deleted_at)}</time></p>
                  </div>
                  <button type="button" className="p-button-ghost" disabled={busy !== null} aria-label={`${item.title} terugzetten`} onClick={() => void putBack(item)}>Terugzetten</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  )
}
