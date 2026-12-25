import { beforeEach, expect, it, vi } from 'vitest'
import { lab, result } from '../portal/lab/fixtures'
import { page, run } from '../portal/runs/fixtures'
import type { Lab, LabResult, Paginated, Run, RunRow } from '../portal/types'
import { demoFetch, resetDemo } from './demoApi'

// A small snapshot of its own, so these tests do not depend on what the example data happens to hold.
vi.mock('./data.json', () => {
  const responses: Record<string, unknown> = {}
  return { default: { made_at: '2026-12-24T10:00:00Z', responses } }
})
const snapshot = (await import('./data.json')).default as unknown as { responses: Record<string, unknown> }

const NOW = new Date('2027-02-01T10:00:00Z')
const get = <T,>(url: string) => demoFetch(url, 'GET', undefined, NOW) as Promise<T>

beforeEach(() => {
  const book = run({ uuid: 'bbbb-2', department: 'books', status: 'approved' })
  snapshot.responses = {
    '/api/team-runs': page([run(), book]),
    '/api/team-runs/aaaa-1': { data: run() },
    '/api/team-runs/bbbb-2': { data: book },
    '/api/trading/lab': lab,
    [`/api/trading/lab/${result.id}`]: result,
  }
  resetDemo()
})

it('lists the example assignments per department and moves their dates along', async () => {
  const ads = await get<Paginated<RunRow>>('/api/team-runs?department=ads&page=1')
  expect(ads.data.map((r) => r.uuid)).toEqual(['aaaa-1'])
  expect(Date.parse(ads.data[0].created_at)).toBeGreaterThan(Date.parse('2027-01-31T00:00:00Z'))
  expect((await get<Paginated<RunRow>>('/api/team-runs?page=1')).data).toHaveLength(2)
  expect((await get<Paginated<RunRow>>('/api/team-runs?status=review&page=1')).data.map((r) => r.uuid)).toEqual(['aaaa-1'])
  expect((await get<{ data: Run }>('/api/team-runs/aaaa-1')).data.steps).toHaveLength(5)
})

it('starts nothing, and says so', async () => {
  await expect(demoFetch('/api/team-runs', 'POST', { department: 'ads', title: 'x', brief: 'y' })).rejects.toThrow(/testversie.*niet gestart en niet bewaard/i)
  expect((await get<Paginated<RunRow>>('/api/team-runs')).data).toHaveLength(2)
})

it('approves in this browser only, says that nothing was sent, and only once', async () => {
  await expect(demoFetch('/api/team-runs/aaaa-1/approve', 'POST')).resolves.toEqual({ message: expect.stringMatching(/testversie.*niets verstuurd of bewaard/i) })
  expect((await get<{ data: Run }>('/api/team-runs/aaaa-1')).data.status).toBe('approved')
  expect((await get<Paginated<RunRow>>('/api/team-runs?department=ads')).data[0].status).toBe('approved')
  await expect(demoFetch('/api/team-runs/aaaa-1/reject', 'POST', { reason: 'toch niet' })).rejects.toMatchObject({ status: 409 })
})

it('rejects only with a reason', async () => {
  await expect(demoFetch('/api/team-runs/aaaa-1/reject', 'POST', { reason: ' ' })).rejects.toMatchObject({ status: 422 })
  await expect(demoFetch('/api/team-runs/aaaa-1/reject', 'POST', { reason: 'te lang' })).resolves.toEqual({ message: expect.stringMatching(/afgewezen/) })
})

it('leaves the dates of old market prices alone, and finds a result under its encoded name', async () => {
  expect((await get<Lab>('/api/trading/lab')).made_at).toBe(lab.made_at)
  const one = await get<LabResult>(`/api/trading/lab/${encodeURIComponent(result.id)}`)
  expect(one.to).toBe(result.to)
  await expect(get('/api/trading/lab/weg')).rejects.toMatchObject({ status: 404 })
})

it('without examples both pages are empty instead of broken', async () => {
  snapshot.responses = {}
  resetDemo()
  expect((await get<Paginated<RunRow>>('/api/team-runs?page=1')).data).toEqual([])
  expect((await get<Lab>('/api/trading/lab')).results).toEqual([])
})
