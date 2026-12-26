import { beforeEach, expect, it } from 'vitest'
import type { Company, DeletedItem, DepartmentDetail, Item, Knowledge, Member, Paginated, SitePage, User } from '../portal/types'
import { builtInText } from '../worlds/text'
import { WORLDS } from '../worlds/worlds'
import { demoFetch, resetDemo } from './demoApi'

beforeEach(() => resetDemo())
const NOW = new Date('2027-02-01T08:00:00Z')
const get = <T,>(url: string) => demoFetch(url, 'GET', undefined, NOW) as Promise<T>
const items = async (key = 'ads') => (await get<{ data: Item[] }>(`/api/departments/${key}/items`)).data

it('every department opens, with a handbook, a board and numbers that fit', async () => {
  expect(Object.keys((await get<User>('/api/me')).departments ?? {})).toHaveLength(9)
  expect((await get<Company>('/api/company')).departments.every((d) => d.access === 'lead')).toBe(true)
  for (const { key } of WORLDS) {
    const detail = await get<DepartmentDetail>(`/api/departments/${key}`)
    const board = await items(key)
    expect(detail.handbook?.body).toContain('voorbeeld')
    expect(board.length).toBeGreaterThan(0)
    expect(detail.counts).toMatchObject({ board: board.length, files: board.filter((i) => i.kind === 'file').length })
  }
})

it('moves, adds, deletes and restores a card in memory', async () => {
  const [first] = await items()
  await demoFetch(`/api/departments/ads/items/${first.id}`, 'PATCH', { status: 'done', position: 0 })
  expect((await items()).find((i) => i.id === first.id)).toMatchObject({ status: 'done', position: 0 })
  const added = (await demoFetch('/api/departments/ads/items', 'POST', { kind: 'file', title: 'Plan', file: new File(['x'], 'plan.txt'), status: 'busy' }, NOW)) as { data: Item }
  expect(added.data).toMatchObject({ file: { name: 'plan.txt', size: 1 }, status: 'busy', updated_at: NOW.toISOString() })
  await demoFetch(`/api/departments/ads/items/${first.id}`, 'DELETE')
  expect((await items()).some((i) => i.id === first.id)).toBe(false)
  const gone = async (key: string) => (await get<{ data: DeletedItem[] }>(`/api/departments/${key}/items?deleted=1`)).data
  expect(await gone('ads')).toMatchObject([{ id: first.id, deleted_at: expect.any(String) }])
  expect(await gone('books')).toEqual([])
  await demoFetch(`/api/departments/ads/items/${first.id}/restore`, 'POST')
  expect(await gone('ads')).toEqual([])
  expect((await items()).some((i) => i.id === first.id)).toBe(true)
  resetDemo()
  expect((await items()).find((i) => i.id === first.id)?.status).toBe(first.status)
})

it('keeps a draft, a publication and the way back', async () => {
  const text = { ...builtInText('ads'), line: 'Voorbeeldzin.' }
  await demoFetch('/api/departments/ads/page', 'PUT', { text, version: 0 })
  expect((await get<DepartmentDetail>('/api/departments/ads')).page).toEqual({ published_at: null, has_draft: true })
  const online = (await demoFetch('/api/departments/ads/page/publish', 'POST', {})) as SitePage
  expect(online).toMatchObject({ draft: null, published: { line: 'Voorbeeldzin.' } })
  await demoFetch('/api/departments/ads/page/revert', 'POST', {})
  expect((await get<DepartmentDetail>('/api/departments/ads')).page).toBeNull()
})

it('hands out a level, writes the handbook, and has knowledge per department', async () => {
  const list = async () => (await get<{ data: Member[] }>('/api/departments/ads/access')).data
  const person = (await list()).find((m) => !m.fixed)!
  await demoFetch(`/api/departments/ads/access/${person.user_id}`, 'PUT', { level: null })
  expect((await list()).find((m) => m.user_id === person.user_id)?.level).toBeNull()
  await demoFetch('/api/departments/ads/handbook', 'PUT', { body: 'Kort.' })
  expect((await get<DepartmentDetail>('/api/departments/ads')).handbook?.body).toBe('Kort.')
  const own = await get<Paginated<Knowledge>>('/api/knowledge?department=ads')
  expect(own.data.map((k) => k.department)).toEqual(['ads'])
  expect((await get<Paginated<Knowledge>>('/api/knowledge')).data.some((k) => k.department)).toBe(false)
})
