/** The API of the static demo (GitHub Pages): made-up answers from data.json, kept in memory. Nothing leaves
 * the browser, and anything that would send or store something says so instead of pretending. Only bundled
 * when VITE_STATIC_DEMO=1. Regenerate the data with `php scripts/demo_snapshot.php`. */
import { ApiError } from '../lib/api'
import snapshot from './data.json'
import { fillSections, sectionRequest } from './section'

type Json = Record<string, unknown>
type Row = Json & { id: number }
const NOTHING_SENT = 'Dit is een testversie met voorbeeldgegevens. Er is niets verstuurd of opgeslagen.'
const DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/
const DAY = 86_400_000

function start() {
  const filled: Record<string, unknown> = structuredClone(snapshot.responses)
  fillSections(filled, snapshot.made_at)
  return filled
}
let store = start()
let asked = 0

export function resetDemo() {
  store = start()
}

/** Shifts every date by the age of the snapshot, so "vandaag" stays today. */
function fresh(value: unknown, now: Date): unknown {
  const shift = now.getTime() - Date.parse(snapshot.made_at)
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string' && DATE.test(v)) {
      if (v.length === 10) return new Date(Date.parse(`${v}T12:00:00Z`) + Math.round(shift / DAY) * DAY).toISOString().slice(0, 10)
      const at = Date.parse(v)
      return Number.isNaN(at) ? v : new Date(at + shift).toISOString()
    }
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  return walk(value)
}

const rows = (path: string) => (store[path] as { data: Row[] }).data
const refuse = (status: number, message: string): never => {
  throw new ApiError(status, { message })
}

function forms(query: URLSearchParams) {
  const all = store['/api/forms'] as Json & { data: Row[] }
  const me = (store['/api/me'] as Row).id
  const status = query.get('status')
  const assigned = query.get('assigned')
  const q = query.get('q')?.toLowerCase()
  const person = (f: Row) => (f.assigned_to as { id: number } | null)?.id
  const data = all.data.filter(
    (f) =>
      (!status || (status === 'open' ? ['new', 'in_progress'].includes(f.status as string) : f.status === status)) &&
      (!assigned || (assigned === 'me' ? person(f) === me : !person(f))) &&
      (!q || [f.name, f.email, f.message].some((v) => String(v).toLowerCase().includes(q))),
  )
  return { ...all, data, total: data.length, current_page: 1, last_page: 1 }
}

const EMPTY = { data: [], total: 0, current_page: 1, last_page: 1 }
/** The snapshot holds one page of all assignments, and every run on its own address. */
function teamRuns(query: URLSearchParams) {
  const all = (store['/api/team-runs'] ?? EMPTY) as Json & { data: Json[] }
  const [department, status] = [query.get('department'), query.get('status')]
  const data = Number(query.get('page') ?? 1) > 1 ? [] : all.data.filter((r) => (!department || r.department === department) && (!status || r.status === status))
  return { ...all, data, total: data.length, current_page: 1, last_page: 1 }
}

function decideRun(uuid: string, kind: string, reason: unknown) {
  const run = (store[`/api/team-runs/${uuid}`] as { data: Json } | undefined)?.data
  if (!run) return refuse(404, 'Deze opdracht bestaat niet.')
  if (run.status !== 'review') return refuse(409, 'Deze opdracht wacht niet op een keuze.')
  if (kind === 'reject' && !String(reason ?? '').trim()) throw new ApiError(422, { message: 'Geef een reden.', errors: { reason: ['Schrijf in een paar woorden waarom.'] } })
  const status = kind === 'approve' ? 'approved' : 'rejected'
  for (const row of [run, ...((store['/api/team-runs'] ?? EMPTY) as { data: Json[] }).data.filter((r) => r.uuid === uuid)]) row.status = status
  return { message: `In deze testversie staat hij nu op ${kind === 'approve' ? 'goedgekeurd' : 'afgewezen'}, tot je de pagina ververst. Er is niets verstuurd of bewaard.` }
}

function setAgent(key: string, change: Json) {
  const detail = store[`/api/agents/${key}`] as { agent: Json } | undefined
  if (!detail) return refuse(404, 'Deze agent bestaat niet.')
  if (detail.agent.locked && change.enabled === false) return refuse(422, 'Deze agent is vergrendeld.')
  Object.assign(detail.agent, change)
  const department = store[`/api/departments/${key.split('.')[0]}`] as { agents: Json[] }
  const { workflow: _workflow, ...listed } = change
  Object.assign(department.agents.find((a) => a.key === key) ?? {}, listed)
  Object.assign((store['/api/trading'] as { agents: Json[] }).agents.find((a) => a.key === key) ?? {}, listed)
  return detail
}

const words = (text: string) => new Set((text.toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []).map((w) => w.slice(0, 6)))
const COMMON = words('hebben kunnen jullie mijn jouw deze zijn wordt worden welke waar wanneer hoeveel verloopt gaat voor naar over niet alleen')

function chat(message: string) {
  const question = [...words(message)].filter((w) => !COMMON.has(w))
  const open = rows('/api/knowledge').filter((k) => !k.department && ['faq', 'pricing', 'policy'].includes(k.category as string))
  const best = open
    .map((k) => ({ k, score: question.filter((w) => words(`${k.title} ${k.body}`).has(w)).length }))
    .sort((a, b) => b.score - a.score)[0]
  const known = best && best.score > 0 && best.score >= question.length / 3
  return known
    ? { conversation_id: ++asked, status: 'answered', reply: best.k.body, show_handoff_form: false }
    : { conversation_id: ++asked, status: 'handoff', reply: 'Dat weet ik niet zeker. In de echte versie neemt een medewerker het nu over. Dit is een testversie, dus er kijkt niemand mee.', show_handoff_form: false }
}

export async function demoFetch(url: string, method: string, body?: unknown, now = new Date()): Promise<unknown> {
  const [path, search = ''] = url.split('?')
  const input = (body ?? {}) as Json

  const section = sectionRequest(store, snapshot.made_at, path, method, new URLSearchParams(search), input)
  if (section !== undefined) return fresh(structuredClone(section), now)

  if (method === 'GET') {
    if (path === '/api/widget/config')
      return { business_name: 'Black Division', greeting: 'Hoi! Dit is de testversie van onze AI-chat. Vraag bijvoorbeeld hoe goedkeuren werkt.', primary_color: '#3F6212', language: 'nl' }
    if (path === '/api/forms') return fresh(forms(new URLSearchParams(search)), now)
    if (path === '/api/team-runs') return fresh(teamRuns(new URLSearchParams(search)), now)
    // Old market prices keep their own dates: moving them along would make the candles a lie.
    if (path.startsWith('/api/trading/lab')) {
      const lab = store[path] ?? store[decodeURIComponent(path)]
      if (!lab && path === '/api/trading/lab') return { made_at: null, disclaimer: 'Papier, geen echt geld, geen advies', results: [] }
      return lab ? structuredClone(lab) : refuse(404, 'Deze uitslag zit niet in de testversie.')
    }
    const found = store[url] ?? store[path]
    if (!found) return refuse(404, 'Dit zit niet in de testversie.')
    return fresh(structuredClone(found), now)
  }

  if (path === '/login' || path === '/logout') return null
  if (path === '/api/chat') return chat(String(input.message ?? ''))
  if (path === '/api/public/document/agree') return refuse(503, 'Dit is een testversie met een voorbeeldvoorstel. Je akkoord is niet vastgelegd.')
  const decision = path.match(/^\/api\/actions\/(\d+)\/(approve|reject)$/)
  if (decision) {
    const pending = store['/api/actions?status=pending'] as { data: Row[]; total: number }
    pending.data = pending.data.filter((a) => a.id !== Number(decision[1]))
    pending.total = pending.data.length
    return { message: decision[2] === 'approve' ? 'Goedgekeurd in de testversie. Er is niets verstuurd.' : 'Afgewezen in de testversie.' }
  }
  if (path === '/api/team-runs') return refuse(503, 'Dit is een testversie: er werkt hier geen team. Je opdracht is niet gestart en niet bewaard.')
  const choice = path.match(/^\/api\/team-runs\/([^/]+)\/(approve|reject)$/)
  if (choice) return decideRun(decodeURIComponent(choice[1]), choice[2], input.reason)
  const agent = path.match(/^\/api\/agents\/([^/]+)$/)
  if (agent && method === 'PATCH') return fresh(structuredClone(setAgent(decodeURIComponent(agent[1]), input)), now)
  return refuse(503, NOTHING_SENT)
}
