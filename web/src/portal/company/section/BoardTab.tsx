import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ApiError, apiFetch, fieldErrors, saveDownload } from '../../../lib/api'
import { useAuth } from '../../auth'
import { Icon } from '../../icons'
import { formatTime, type Item, type ItemStatus } from '../../types'
import { Loading, Notice, TabHead } from '../../ui'
import { keptWork, useLeaveGuard } from '../../useLeaveGuard'
import { reaches } from '../levels'
import { COLUMN, COLUMNS, editPlace, inColumn, isWritten, KIND, newItem, placeAt, size, webAddress, withFile, type NewItem } from './board'
import { DeletedItems } from './DeletedItems'
import { AddItem, EditItem } from './ItemForm'
import { sectionApi, useSection } from './section'

type Move = (item: Item, status: ItemStatus, position: number) => void
type Spot = { status: ItemStatus; index: number }
const TYPE = 'text/plain'

const problem = (err: unknown, otherwise: string) =>
  err instanceof ApiError && err.status === 403 ? 'Geen toegang: je mag op dit bord niets veranderen.'
    : err instanceof ApiError && err.status === 429 ? 'Dat ging te snel achter elkaar. Wacht een minuut en probeer het opnieuw.' : otherwise

/** Notes, links and files in three columns. A card moves by dragging, by its menu, or with the arrow keys on its handle. */
export function BoardTab() {
  const { department, level, update } = useSection()
  const canEdit = reaches(level, 'edit')
  const user = useAuth().user?.id
  const place = `item:${user}:${department}:new`
  const [kept] = useState(() => (canEdit ? keptWork<NewItem>(place) : null))
  const [items, setItems] = useState<Item[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const [removed, setRemoved] = useState<Item | null>(null)
  const [shown, setShown] = useState<ItemStatus>(kept?.status ?? 'idea')
  const [adding, setAdding] = useState<NewItem | null>(kept)
  const [back, setBack] = useState(kept !== null)
  const [sending, setSending] = useState(false)
  /** Goes up when the form opens or moves, so an old message does not come along. */
  const [round, setRound] = useState(0)
  /** Goes up when something was deleted or put back. */
  const [changes, setChanges] = useState(0)
  const forget = useLeaveGuard(place, adding && isWritten(adding) ? adding : null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const board = useRef<HTMLDivElement>(null)
  /** The control that gets the focus once the board is drawn again. */
  const focus = useRef<string | null>(null)
  /** Moves go out one after the other, so the last one also arrives last. */
  const queue = useRef(Promise.resolve())
  const waiting = useRef(0) // moves the server has not answered yet

  const load = useCallback(() => apiFetch<{ data: Item[] }>(sectionApi(department, '/items')).then((r) => { setItems(r.data); return r.data }), [department])
  const first = useCallback(() => { setFailed(false); load().catch(() => setFailed(true)) }, [load])
  useEffect(() => {
    load().then((all) => {
      // On a phone one column shows: the one with a card that was still being changed.
      const open = !kept && canEdit && all.find((i) => keptWork(editPlace(user, department, i.id)))
      if (open) setShown(open.status)
    }).catch(() => setFailed(true))
  }, [load, kept, canEdit, user, department])

  useLayoutEffect(() => {
    if (!focus.current) return
    const target = board.current?.querySelector<HTMLElement>(focus.current)
    if (target) { target.focus(); focus.current = null }
  })

  /** Keeps the number in the tab right. */
  const count = (item: Item, by: 1 | -1) =>
    update((d) => ({ ...d, counts: { ...d.counts, board: Math.max(0, d.counts.board + by), files: Math.max(0, d.counts.files + (item.kind === 'file' ? by : 0)) } }))

  /** Opens the form in a column, or takes the open one there with everything in it. */
  const add = (status: ItemStatus, file?: File) => {
    const draft = { ...(adding ?? newItem(status)), status }
    setAdding(file ? withFile(draft, file) : draft)
    setRound((n) => n + 1)
    setShown(status)
    focus.current = '[data-new] input[name="title"]'
  }

  const move: Move = (item, status, position) => {
    // By place in the list: the numbers of the server can have holes where a card was.
    if (!items || (item.status === status && inColumn(items, status).findIndex((i) => i.id === item.id) === position)) return
    const next = placeAt(items, item.id, status, position)
    const total = inColumn(next, status).length
    setItems(next)
    setShown(status)
    setError(null)
    focus.current = `[data-grip="${item.id}"]`
    setSaid(`${item.title} staat nu in ${COLUMN[status]}, plek ${position + 1} van ${total}.`)
    waiting.current += 1
    queue.current = queue.current.then(async () => {
      try {
        await apiFetch(sectionApi(department, `/items/${item.id}`), { method: 'PATCH', json: { status, position } })
        // Other cards shifted too, perhaps on top of what a colleague did. Read it back once the last move is in.
        if ((waiting.current -= 1) === 0) await load().catch(() => undefined)
      } catch (err) {
        waiting.current -= 1
        setSaid('')
        setError(problem(err, 'Verplaatsen lukte niet. De kaart staat weer waar hij stond.'))
        // What the server has is the truth; if that does not come either, back to how it was.
        await load().catch(() => setItems(items))
      }
    })
  }

  async function remove(item: Item) {
    setError(null)
    try {
      await apiFetch(sectionApi(department, `/items/${item.id}`), { method: 'DELETE' })
      setItems((now) => now?.filter((i) => i.id !== item.id) ?? null)
      count(item, -1)
      focus.current = '[data-undo]'
      setRemoved(item)
      setChanges((n) => n + 1)
      setSaid(`${item.title} is verwijderd.`)
    } catch (err) {
      setError(problem(err, 'Verwijderen lukte niet. Probeer het opnieuw.'))
    }
  }

  /** Gives back what went wrong, to show where the button was. */
  async function restore(item: Item): Promise<string | null> {
    try {
      const back = await apiFetch<{ data?: Item } | null>(sectionApi(department, `/items/${item.id}/restore`), { method: 'POST' })
      focus.current = `[data-grip="${item.id}"]`
      setItems((now) => [...(now ?? []).filter((i) => i.id !== item.id), back?.data ?? item])
      count(item, 1)
      setRemoved((now) => (now?.id === item.id ? null : now))
      setChanges((n) => n + 1)
      setShown(item.status)
      setSaid(`${item.title} staat weer in ${COLUMN[item.status]}.`)
      return null
    } catch (err) {
      return fieldErrors(err).item ?? problem(err, 'Terugzetten lukte niet. Probeer het opnieuw.')
    }
  }

  const spotIn = (e: DragEvent, status: ItemStatus): Spot => {
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c.dataset.card !== String(dragged))
    const under = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 })
    return { status, index: under === -1 ? cards.length : under }
  }
  const files = (e: DragEvent) => [...e.dataTransfer.types].includes('Files')
  const over = (e: DragEvent, status: ItemStatus) => {
    if (dragged === null && !files(e)) return
    e.preventDefault()
    const next = spotIn(e, status)
    if (spot?.status !== next.status || spot.index !== next.index) setSpot(next)
  }
  const drop = (e: DragEvent, status: ItemStatus) => {
    e.preventDefault()
    const { index } = spotIn(e, status)
    const item = items?.find((i) => i.id === dragged)
    if (item) move(item, status, index)
    else if (e.dataTransfer.files[0] && sending) setError('Er wordt nog een kaart bewaard. Sleep het bestand daarna opnieuw.')
    else if (e.dataTransfer.files[0] && canEdit) add(status, e.dataTransfer.files[0])
    setDragged(null)
    setSpot(null)
  }

  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Notice tone="danger">Het bord laadt niet.</Notice>
        <button type="button" className="p-button-ghost" onClick={first}>Opnieuw proberen</button>
      </div>
    )
  }

  return (
    <>
      <TabHead title="Bord" sub={canEdit ? 'Notities, links en bestanden van deze afdeling. Sleep een kaart, of gebruik de knop met de pijlen.' : 'Notities, links en bestanden van deze afdeling.'} />
      {error && <Notice tone="danger">{error}</Notice>}
      <p role="status" className="sr-only">{said}</p>
      {!items && <Loading />}
      {items && (
        // A file that lands next to a column does not replace the page.
        <div ref={board} onDragOver={(e) => { if (files(e)) e.preventDefault() }} onDrop={(e) => { if (files(e)) e.preventDefault() }}>
          <div role="group" aria-label="Kolom kiezen" className="ds-column-pick">
            {COLUMNS.map((c) => (
              <button key={c.status} type="button" className="pt-chip" aria-pressed={shown === c.status} onClick={() => setShown(c.status)}>
                {c.label} <span className="bd-num text-muted">{inColumn(items, c.status).length}</span>
              </button>
            ))}
          </div>
          <div className="ds-board">
            {COLUMNS.map((c) => {
              const cards = inColumn(items, c.status)
              const mark = spot?.status === c.status ? spot.index : -1
              const others = cards.filter((i) => i.id !== dragged)
              return (
                <section
                  key={c.status} aria-label={c.label} data-shown={shown === c.status || undefined} data-over={mark >= 0 || undefined}
                  onDragOver={(e) => over(e, c.status)} onDrop={(e) => drop(e, c.status)}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSpot(null) }}
                >
                  <header>
                    <h3>{c.label}</h3>
                    <span className="bd-num text-sm text-muted">{cards.length}</span>
                    {canEdit && (
                      <button type="button" data-add={c.status} className="ds-icon ml-auto" disabled={sending} aria-label={`Toevoegen aan ${c.label}`} onClick={() => add(c.status)}>
                        <Icon name="add" />
                      </button>
                    )}
                  </header>
                  {adding?.status === c.status && (
                    <AddItem
                      key={round} draft={adding} back={back} onBusy={setSending}
                      onChange={(part) => setAdding((now) => now && { ...now, ...part })}
                      onDone={(item) => {
                        forget()
                        setAdding(null)
                        setBack(false)
                        focus.current = item ? `[data-grip="${item.id}"]` : `[data-add="${c.status}"]`
                        if (!item) return
                        setItems((now) => [...(now ?? []), item])
                        count(item, 1)
                        setSaid(`${item.title} staat in ${COLUMN[item.status]}.`)
                      }}
                    />
                  )}
                  {cards.length === 0 && adding?.status !== c.status && <p className="ds-column-empty">{c.empty}</p>}
                  <ul role="list">
                    {cards.map((item, place) => (
                      <Card
                        key={item.id} item={item} place={place} total={cards.length} canEdit={canEdit}
                        lengths={Object.fromEntries(COLUMNS.map((x) => [x.status, inColumn(items, x.status).length])) as Record<ItemStatus, number>}
                        line={dragged !== item.id && others[mark]?.id === item.id ? 'above' : dragged !== item.id && mark === others.length && others.at(-1)?.id === item.id ? 'below' : undefined}
                        dragging={dragged === item.id}
                        onDrag={(on) => { setDragged(on ? item.id : null); if (!on) setSpot(null) }}
                        onMove={move} onRemove={() => void remove(item)} onError={setError}
                        onChange={(changed) => {
                          focus.current = `[data-edit="${item.id}"]`
                          if (changed) setItems((now) => now?.map((i) => (i.id === item.id ? { ...changed, status: i.status, position: i.position } : i)) ?? null)
                        }}
                      />
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
          {removed && (
            <div className="ds-undo">
              <p className="min-w-0 truncate">{removed.title} is verwijderd</p>
              <button type="button" data-undo className="p-button-ghost" aria-label={`Zet ${removed.title} terug`} onClick={() => void restore(removed).then(setError)}>Zet terug</button>
              <button type="button" className="ds-icon" aria-label="Melding sluiten" onClick={() => setRemoved(null)}><Icon name="close" /></button>
            </div>
          )}
          {canEdit && <DeletedItems changes={changes} onRestore={restore} />}
        </div>
      )}
    </>
  )
}

type CardProps = {
  item: Item
  place: number
  total: number
  lengths: Record<ItemStatus, number>
  canEdit: boolean
  line?: 'above' | 'below'
  dragging: boolean
  onDrag: (on: boolean) => void
  onMove: Move
  onRemove: () => void
  onChange: (item: Item | null) => void
  onError: (message: string) => void
}

function Card({ item, place, total, lengths, canEdit, line, dragging, onDrag, onMove, onRemove, onChange, onError }: CardProps) {
  const { department } = useSection()
  const [open, setOpen] = useState(false)
  const user = useAuth().user?.id
  const [editing, setEditing] = useState(() => canEdit && keptWork(editPlace(user, department, item.id)) !== null)
  const [whole, setWhole] = useState(false)
  const column = COLUMNS.findIndex((c) => c.status === item.status)
  const url = webAddress(item.url)
  const long = (item.body?.length ?? 0) > 280

  /** To another column: at the end, where there is room. */
  const across = (by: number) => {
    const next = COLUMNS[column + by]
    if (next) onMove(item, next.status, lengths[next.status])
  }
  const along = (by: number) => { if (place + by >= 0 && place + by < total) onMove(item, item.status, place + by) }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: () => across(-1), ArrowRight: () => across(1), ArrowUp: () => along(-1), ArrowDown: () => along(1) }[e.key]
    if (!step) return
    e.preventDefault()
    setOpen(false)
    step()
  }

  if (editing) {
    return (
      <li className="ds-card" data-card={item.id}>
        <EditItem item={item} onDone={(changed) => { setEditing(false); onChange(changed) }} />
      </li>
    )
  }
  return (
    <li
      className="ds-card" data-card={item.id} data-kind={item.kind} data-line={line} data-dragging={dragging || undefined} draggable={canEdit}
      // The text of a card can still be selected: from there no drag starts.
      onPointerDown={(e) => { if (canEdit) e.currentTarget.draggable = !(e.target as Element).closest('[data-text]') }}
      onDragStart={(e) => { e.dataTransfer.setData(TYPE, String(item.id)); e.dataTransfer.effectAllowed = 'move'; onDrag(true) }}
      onDragEnd={() => onDrag(false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        setOpen(false)
        e.currentTarget.querySelector<HTMLElement>('[data-grip]')?.focus()
      }}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 text-muted" title={KIND[item.kind]}><Icon name={item.kind} size={18} /></span>
        <h4 className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{item.title}</h4>
      </div>
      {item.body && <p data-text className="ds-card-text" data-short={(long && !whole) || undefined}>{item.body}</p>}
      {long && <button type="button" className="pt-quiet -ml-3 justify-self-start" aria-expanded={whole} onClick={() => setWhole(!whole)}>{whole ? 'Minder tonen' : 'Alles lezen'}</button>}
      {item.kind === 'link' && (url
        ? <a className="ds-card-go" href={url.href} target="_blank" rel="noopener noreferrer" draggable={false}>{url.host.replace(/^www\./, '')}{url.pathname === '/' ? '' : url.pathname}<span className="sr-only"> (opent een nieuw tabblad)</span></a>
        : <p className="ds-card-text">{item.url}</p>)}
      {item.file && (
        <button
          type="button" className="ds-card-go" aria-label={`Download ${item.file.name}`}
          onClick={() => saveDownload(sectionApi(department, `/items/${item.id}/file`), {}, item.file!.name).catch((err) => onError(err instanceof ApiError && err.body.message && err.status === 503 ? err.body.message : `${item.file!.name} downloaden lukte niet. Probeer het opnieuw.`))}
        >
          <span className="min-w-0 truncate">{item.file.name}</span> <span className="shrink-0 text-muted">{size(item.file.size)}</span>
        </button>
      )}
      <p className="text-[0.75rem] text-muted">{item.created_by && `${item.created_by}, `}<time dateTime={item.updated_at}>{formatTime(item.updated_at)}</time></p>
      {canEdit && (
        <div className="ds-card-tools">
          <button type="button" data-grip={item.id} className="ds-icon" aria-label={`Verplaats ${item.title}`} aria-expanded={open} title="Verplaats: pijltjestoetsen of menu" onClick={() => setOpen(!open)} onKeyDown={onKey}>
            <Icon name="move" size={18} />
          </button>
          <button type="button" data-edit={item.id} className="pt-quiet" aria-label={`Bewerk ${item.title}`} onClick={() => setEditing(true)}>Bewerk</button>
          <button type="button" className="pt-quiet ml-auto" data-tone="danger" aria-label={`Verwijder ${item.title}`} onClick={onRemove}>Verwijder</button>
          {open && (
            <div role="group" aria-label={`${item.title} verplaatsen`} className="ds-move">
              {COLUMNS.filter((c) => c.status !== item.status).map((c) => (
                <button key={c.status} type="button" className="pt-chip" onClick={() => { setOpen(false); onMove(item, c.status, lengths[c.status]) }}>Naar {c.label}</button>
              ))}
              {place > 0 && <button type="button" className="pt-chip" onClick={() => { setOpen(false); along(-1) }}>Omhoog</button>}
              {place < total - 1 && <button type="button" className="pt-chip" onClick={() => { setOpen(false); along(1) }}>Omlaag</button>}
            </div>
          )}
        </div>
      )}
    </li>
  )
}
