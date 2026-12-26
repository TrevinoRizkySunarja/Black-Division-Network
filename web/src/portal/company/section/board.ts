import type { Item, ItemKind, ItemStatus } from '../../types'

export const COLUMNS: { status: ItemStatus; label: string; empty: string }[] = [
  { status: 'idea', label: 'Idee', empty: 'Nog geen ideeën.' },
  { status: 'busy', label: 'Bezig', empty: 'Hier wordt nu niets gedaan.' },
  { status: 'done', label: 'Klaar', empty: 'Nog niets afgerond.' },
]
export const COLUMN = Object.fromEntries(COLUMNS.map((c) => [c.status, c.label])) as Record<ItemStatus, string>
export const KIND: Record<ItemKind, string> = { note: 'Notitie', link: 'Link', file: 'Bestand' }

export const MAX_BYTES = 8 * 1024 * 1024
export const EXTENSIONS = ['pdf', 'png', 'jpg', 'webp', 'txt', 'md', 'csv', 'xlsx', 'docx']
export const LIMITS = `Hooguit 8 MB. ${EXTENSIONS.slice(0, -1).join(', ')} of ${EXTENSIONS.at(-1)}.`

export const inColumn = (items: Item[], status: ItemStatus) =>
  items.filter((i) => i.status === status).sort((a, b) => a.position - b.position || a.id - b.id)

/** The same list with one card at another place; both columns are numbered again from 0, like the server does. */
export function placeAt(items: Item[], id: number, status: ItemStatus, position: number): Item[] {
  const moving = items.find((i) => i.id === id)
  if (!moving) return items
  const target = inColumn(items.filter((i) => i.id !== id), status)
  target.splice(position, 0, { ...moving, status })
  const place = new Map(target.map((i, n) => [i.id, n]))
  return items.map((i) => (i.id === id ? { ...i, status } : i)).map((i) => ({ ...i, position: place.get(i.id) ?? i.position }))
}

const number = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 })
export const size = (bytes: number) =>
  bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} kB` : `${number.format(bytes / 1024 / 1024)} MB`

/** What the browser can already say about a file. The server looks inside it as well. */
export function fileProblem(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (![...EXTENSIONS, 'jpeg'].includes(extension)) return `${file.name} kan niet op het bord. Wel: ${EXTENSIONS.join(', ')}.`
  if (file.size > MAX_BYTES) return `${file.name} is ${size(file.size)}. Hooguit 8 MB per bestand.`
  if (file.size === 0) return `${file.name} is leeg.`
  return null
}

/** Only a web address becomes a link; anything else on a card stays text. */
export function webAddress(url: string | null): URL | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed : null
  } catch {
    return null
  }
}
