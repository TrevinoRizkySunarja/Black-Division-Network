import { apiFetch } from '../lib/api'
import type { Paginated } from './types'

/** Every page of a list that has to be complete, and the number the server counts. */
export async function allPages<T extends { id: number }>(path: string): Promise<{ data: T[]; total: number }> {
  const first = await apiFetch<Paginated<T>>(path)
  const all = new Map(first.data.map((x) => [x.id, x]))
  for (let page = 2; page <= (first.last_page ?? 1); page++) {
    const next = await apiFetch<Paginated<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${page}`)
    for (const x of next.data) all.set(x.id, x) // something added meanwhile pushes an entry to the next page: still once
  }
  return { data: [...all.values()], total: first.total ?? all.size }
}
