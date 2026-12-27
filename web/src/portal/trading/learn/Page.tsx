import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { day } from '../../lab/lab'
import { Crumbs, Loading, TabHead } from '../../ui'
import { useLibrary } from '../api'
import type { Libraries, LibraryName } from '../types'
import { useTitle } from '../hooks'
import { Gone } from '../ui'
import { LEARN, partOf } from './places'

/** One part of the material: its head stands at once, the rest when the file is in. */
export function Part<K extends LibraryName>({ name, title, sub, children }: { name: K; title: string; sub: ReactNode; children: (data: Libraries[K]) => ReactNode }) {
  useTitle(title)
  return (
    <>
      <TabHead title={title} sub={sub} />
      <Material name={name}>{children}</Material>
    </>
  )
}

const CHANGES = new Set<LibraryName>(['basics', 'brokers', 'courses', 'services'])
export function Material<K extends LibraryName>({ name, children }: { name: K; children: (data: Libraries[K]) => ReactNode }) {
  const { data, problem, retry } = useLibrary(name)
  if (!data) return problem ? <Gone problem={problem} missing="Dit onderdeel wordt nog gemaakt." onRetry={retry} /> : <Loading tall />
  return <>{children(data)}{data.checked_at && <p className="text-[0.8125rem] text-muted">Nagekeken op {day(data.checked_at)}.{CHANGES.has(name) && ' Kosten en regels veranderen: kijk ook bij de bron.'}</p>}</>
}

type Item = { key: string }
/** One lesson, pattern, strategy or assignment on its own address, with the way back and to its neighbours. */
export function Single<K extends LibraryName, T extends Item>({ name, items, id, titleOf, missing, children }: {
  name: K; items: (data: Libraries[K]) => T[]; id: string; titleOf: (item: T) => string; missing: string; children: (item: T, data: Libraries[K]) => ReactNode
}) {
  const base = `${LEARN}/${name}`
  const label = partOf(name)!.label
  const data = useLibrary(name).data
  const all = data ? items(data) : []
  const at = all.findIndex((i) => i.key === id)
  const item = all[at]
  useTitle(item ? titleOf(item) : label)
  const near = (i: T | undefined, way: string) => i && <Link to={`${base}/${i.key}`} className="p-button-ghost"><span className="text-muted">{way}</span> {titleOf(i)}</Link>
  return (
    <>
      <Crumbs label="Terug" trail={[{ to: base, label }]} here={item && titleOf(item)} />
      <Material name={name}>
        {(d) => item ? <>{children(item, d)}<nav aria-label="Vorige en volgende" className="tr-buttons justify-between">{near(all[at - 1], 'Vorige:') ?? <span />}{near(all[at + 1], 'Volgende:')}</nav></> : <p role="alert" className="pt-rows pt-empty">{missing}</p>}
      </Material>
    </>
  )
}

/** Chips that filter a list. `all` is always first. */
export function Filter<T extends string>({ label, value, options, onChange }: { label: string; value: T | ''; options: [T, string][]; onChange: (v: T | '') => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {[['', 'Alles'] as const, ...options].map(([key, text]) => <button key={key} type="button" className="pt-chip" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}
    </div>
  )
}
