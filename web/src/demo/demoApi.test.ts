import { beforeEach, expect, it } from 'vitest'
import type { Action, Paginated, User } from '../portal/types'
import { ApiError } from '../lib/api'
import { demoFetch, resetDemo } from './demoApi'

beforeEach(() => resetDemo())
const NOW = new Date('2027-02-01T08:00:00Z')

it('signs the visitor in as the example owner', async () => {
  const me = (await demoFetch('/api/me', 'GET', undefined, NOW)) as User
  expect(me.email).toBe('eigenaar@example.test')
})

it('moves every date along, so the demo never looks old', async () => {
  const res = (await demoFetch('/api/actions?status=pending', 'GET', undefined, NOW)) as Paginated<Action>
  const newest = Math.max(...res.data.map((a) => Date.parse(a.created_at)))
  expect(NOW.getTime() - newest).toBeLessThan(2 * 3_600_000)
  expect(NOW.getTime() - newest).toBeGreaterThan(0)
})

it('takes an approved action out of the inbox', async () => {
  const list = async () => ((await demoFetch('/api/actions?status=pending', 'GET')) as Paginated<Action>).data
  const [first, ...rest] = await list()
  expect(await demoFetch(`/api/actions/${first.id}/approve`, 'POST', { text: 'ok' })).toEqual({ message: expect.stringMatching(/niets verstuurd/i) })
  expect((await list()).map((a) => a.id)).toEqual(rest.map((a) => a.id))
})

it('switches an agent, but never a locked one', async () => {
  await demoFetch('/api/agents/trading.entry', 'PATCH', { enabled: false })
  const entry = (await demoFetch('/api/agents/trading.entry', 'GET')) as { agent: { enabled: boolean } }
  const department = (await demoFetch('/api/departments/trading', 'GET')) as { agents: { key: string; enabled: boolean }[] }
  expect(entry.agent.enabled).toBe(false)
  expect(department.agents.find((a) => a.key === 'trading.entry')?.enabled).toBe(false)
  await expect(demoFetch('/api/agents/trading.risk', 'PATCH', { enabled: false })).rejects.toBeInstanceOf(ApiError)
})

it('filters forms by status, person and text', async () => {
  const get = async (q: string) => ((await demoFetch(`/api/forms?${q}`, 'GET')) as { data: { status: string; name: string }[] }).data
  expect((await get('status=open')).map((f) => f.status).sort()).toEqual(['in_progress', 'new'])
  expect(await get('status=open&assigned=me')).toHaveLength(1)
  expect((await get('status=open&q=kapsalon')).map((f) => f.name)).toEqual(['Kapsalon Lok (voorbeeld)'])
})

it('never pretends that something was sent or saved', async () => {
  for (const [path, method] of [['/api/contact', 'POST'], ['/api/chat/1/contact', 'POST'], ['/api/users', 'POST'], ['/api/trading/reset', 'POST'], ['/api/knowledge/1', 'DELETE'], ['/api/public/document/agree', 'POST'], ['/api/documents/x/send', 'POST']] as const)
    await expect(demoFetch(path, method, {})).rejects.toThrow(/testversie/i)
})

it('opens an example proposal for the client page', async () => {
  const res = (await demoFetch('/api/public/document', 'GET', undefined, NOW)) as { data: { status: string; content: { valid_until: string } } }
  expect(res.data.status).toBe('sent')
  expect(Date.parse(res.data.content.valid_until)).toBeGreaterThan(NOW.getTime())
})

it('answers the chat only from the example knowledge base and hands the rest over', async () => {
  const known = (await demoFetch('/api/chat', 'POST', { message: 'Hoe lang bewaren jullie mijn gegevens?' })) as { status: string; reply: string }
  expect(known.status).toBe('answered')
  expect(known.reply).toContain('90 dagen')
  const unknown = (await demoFetch('/api/chat', 'POST', { message: 'Wat is de hoofdstad van Peru?' })) as { status: string; reply: string }
  expect(unknown.status).toBe('handoff')
  const internal = (await demoFetch('/api/chat', 'POST', { message: 'Hoe verloopt de verwerkersovereenkomst bij een nieuwe klant?' })) as { reply: string }
  expect(internal.reply).not.toContain('Eerst de verwerkersovereenkomst')
})
