/**
 * The sections of the departments in the static demo: levels, handbook, board, site text and access. All made up, kept in
 * memory, and only filled in where the snapshot does not have it. Dates are written as of the snapshot; demoApi moves
 * them along, so what a visitor changes reads as "just now".
 */
import { ApiError } from '../lib/api'
import { WORLDS } from '../worlds/worlds'
import type { DeletedItem, Item, ItemStatus, Knowledge, Level, Member, SitePage, User } from '../portal/types'
import { inColumn, placeAt } from '../portal/company/section/board'

export type Store = Record<string, unknown>
type Json = Record<string, unknown>

const KEYS = WORLDS.map((w) => w.key as string)
const nameOf = (key: string) => WORLDS.find((w) => w.key === key)?.name ?? key
const at = (madeAt: string, hours: number) => new Date(Date.parse(madeAt) - hours * 3_600_000).toISOString()

type Card = [status: ItemStatus, kind: Item['kind'], title: string, body: string | null, extra?: string]
const CARDS: Record<string, Card[]> = {
  chatbots: [
    ['idea', 'note', 'Vraag over parkeren toevoegen', 'Drie bezoekers van bakkerij Het Voorbeeld vroegen waar ze kunnen parkeren. De chat weet dat nog niet.'],
    ['busy', 'link', 'Openingstijden rond de feestdagen', 'Navragen bij de klant en dan in de kennisbank.', 'https://example.com/feestdagen'],
  ],
  software: [
    ['idea', 'note', 'Afspraken afzeggen zonder inloggen', 'Wens van fietsenmaker De Demo. Eerst uitzoeken hoe we misbruik voorkomen.'],
    ['busy', 'file', 'Schets van het afsprakenscherm', null, 'schets-afspraken.pdf'],
    ['done', 'note', 'Test op een oude telefoon', 'Alles past op 320 pixels breed.'],
  ],
  growth: [
    ['idea', 'note', 'Drie buurten vergelijken', 'Voor lunchroom Proefversie: waar zitten de kantoren?'],
    ['done', 'link', 'Lijst met bronnen', 'Alleen openbare bronnen, met datum.', 'https://example.com/bronnen'],
  ],
  admin: [
    ['busy', 'file', 'Bonnen van november', 'Verzonnen bonnen, om de herkenning te testen.', 'bonnen-voorbeeld.csv'],
    ['done', 'note', 'Vaste omschrijvingen', 'Elf leveranciers hebben nu een vaste omschrijving.'],
  ],
  ads: [
    ['idea', 'note', 'Winteractie voor fietsenmaker De Demo', 'Invalshoek: wie nu een beurt plant, hoeft in maart niet te wachten.'],
    ['idea', 'link', 'Regels voor reclame', 'Nalezen voor we een korting noemen.', 'https://example.com/reclameregels'],
    ['busy', 'note', 'Twee koppen kiezen', 'A: "Je fiets klaar voor de winter." B: "Een beurt voor de drukte."'],
    ['busy', 'file', 'Foto van de werkplaats', 'Zonder klanten of kentekens in beeld.', 'werkplaats-voorbeeld.jpg'],
    ['done', 'note', 'Bewijslijst', 'Elke belofte heeft een bron, of is geschrapt.'],
  ],
  faceless: [
    ['idea', 'note', 'Serie over kamerplanten', 'Vijf korte filmpjes, zonder gezicht en met een eigen ingesproken stem.'],
    ['busy', 'file', 'Script aflevering 1', null, 'script-aflevering-1.docx'],
  ],
  data: [
    ['idea', 'note', 'Waarom is dinsdag zo stil?', 'Vraag van lunchroom Proefversie. Eerst kijken of er genoeg dagen in de export zitten.'],
    ['done', 'file', 'Opgeschoonde export', 'Verzonnen cijfers.', 'omzet-voorbeeld.xlsx'],
  ],
  books: [
    ['idea', 'note', 'Titel voor het kookboek', 'Kandidaten: "Een pan, een half uur" en "Doordeweeks".'],
    ['busy', 'note', 'Hoofdstuk 3 nalezen', 'De hoeveelheden kloppen nog niet bij de soep.'],
  ],
  trading: [
    ['idea', 'note', 'Uitslagen op weekkoersen bekijken', 'Papier, geen echt geld, geen advies. Zijn er dan nog genoeg trades om iets te zeggen?'],
    ['done', 'note', 'Kosten per trade nagerekend', 'De desk rekent met dezelfde kosten als het lab.'],
  ],
}

const OWN: Record<string, [string, string]> = {
  chatbots: ['Toon van de chat (voorbeeld)', 'Kort, vriendelijk, met "je". Bij twijfel geen gok maar een naam en e-mailadres vragen.'],
  ads: ['Woorden die we niet gebruiken (voorbeeld)', 'Gratis, gegarandeerd en de beste. Tenzij er een bron bij staat.'],
  books: ['Opbouw van een hoofdstuk (voorbeeld)', 'Eerst het plaatje, dan wat je nodig hebt, dan de stappen. Hooguit twee pagina’s.'],
}

const handbook = (name: string) => `# ${name}: voorbeeldhandboek

Dit is een voorbeeld. In het echte portaal staat hier hoe de afdeling werkt.

## Zo werkt het team

1. De **Tracker** zoekt uit wat er al bekend is en noemt zijn bron.
2. De **Predictor** kijkt wat er mis kan gaan.
3. De **Commander** kiest en schrijft op waarom.
4. De **Maker** maakt het.
5. De **Reflector** leest het streng na. Daarna beslist een mens.

## Grenzen

- Er gaat niets de deur uit zonder akkoord.
- Geen gegevens van echte klanten in een opdracht.
- Klopt een feit niet zeker, dan staat dat erbij.
`

const itemsOf = (store: Store, key: string) => (store[`/api/departments/${key}/items`] as { data: Item[] }).data
const emptyPage: SitePage = { draft: null, published: null, published_at: null, published_by: null, version: 0 }

export function fillSections(store: Store, madeAt: string) {
  removed.clear()
  const me = store['/api/me'] as User | undefined
  if (!me) return
  me.departments ??= Object.fromEntries(KEYS.map((k) => [k, 'lead' as Level]))
  for (const d of (store['/api/company'] as { departments: Json[] } | undefined)?.departments ?? []) if (d.access === undefined) d.access = 'lead'

  const people = ((store['/api/users'] as { data: { id: number; name: string; email: string; role: Member['role'] }[] } | undefined)?.data ?? [])
  if (people.length < 2) {
    people.splice(0, people.length,
      { id: me.id, name: me.name, email: me.email, role: me.role },
      { id: 902, name: 'Sam Voorbeeld', email: 'sam@example.test', role: 'manager' },
      { id: 903, name: 'Noor Voorbeeld', email: 'noor@example.test', role: 'viewer' })
    store['/api/users'] = { data: people }
  }

  const knowledge = store['/api/knowledge'] as { data: Knowledge[] } | undefined
  let id = 9000
  KEYS.forEach((key, n) => {
    const detail = store[`/api/departments/${key}`] as Json | undefined
    if (!detail) return
    detail.access ??= 'lead'
    detail.handbook ??= { body: handbook(nameOf(key)), updated_at: at(madeAt, 50 + n), updated_by: me.name }
    if (detail.page === undefined) detail.page = null
    const places: Record<string, number> = {}
    store[`/api/departments/${key}/items`] ??= {
      data: (CARDS[key] ?? []).map(([status, kind, title, body, extra], i): Item => ({
        id: ++id, kind, title, body, status, position: (places[status] = (places[status] ?? -1) + 1), created_by: i % 2 ? people[1].name : me.name, updated_at: at(madeAt, 3 + i * 7),
        url: kind === 'link' ? extra ?? null : null,
        file: kind === 'file' && extra ? { name: extra, size: 48_000 + extra.length * 9_000, mime: 'application/octet-stream' } : null,
      })),
    }
    store[`/api/departments/${key}/page`] ??= { ...emptyPage }
    store[`/api/departments/${key}/access`] ??= {
      data: people.map((p, i): Member => {
        const fixed = p.role === 'owner' || p.role === 'director'
        return { user_id: p.id, name: p.name, email: p.email, role: p.role, fixed, level: fixed ? 'lead' : i % 2 ? (n < 6 ? 'edit' : null) : n < 3 ? 'view' : null }
      }),
    }
    const own = OWN[key]
    if (own && knowledge && !knowledge.data.some((k) => k.department === key)) knowledge.data.push({ id: ++id, title: own[0], body: own[1], category: 'sop', is_active: true, department: key })
  })
}

/** An answer for a request about a section, or undefined when it is about something else. */
export function sectionRequest(store: Store, madeAt: string, path: string, method: string, query: URLSearchParams, input: Json): unknown {
  const knowledge = store['/api/knowledge'] as { data: Knowledge[] } | undefined
  if (path === '/api/knowledge' && method === 'GET' && knowledge) {
    const data = knowledge.data.filter((k) => (k.department ?? null) === query.get('department'))
    return { ...knowledge, data, total: data.length }
  }
  if (path === '/api/knowledge' && method === 'POST' && input.department && knowledge) {
    const entry = { ...input, id: 1 + Math.max(9999, ...knowledge.data.map((k) => k.id)) } as Knowledge
    knowledge.data.push(entry)
    return { data: entry }
  }
  const entryId = /^\/api\/knowledge\/(\d+)$/.exec(path)?.[1]
  // General knowledge is what the example chat answers from: that stays as it is.
  const entry = entryId && knowledge?.data.find((k) => k.id === Number(entryId) && k.department)
  if (entry && knowledge) {
    if (method === 'DELETE') { knowledge.data = knowledge.data.filter((k) => k !== entry); return null }
    return { data: Object.assign(entry, input) }
  }

  const part = /^\/api\/departments\/([a-z]+)(?:\/(items|page|access|handbook)(?:\/(\d+|publish|revert))?(?:\/(restore))?)?$/.exec(path)
  const detail = part && (store[`/api/departments/${part[1]}`] as Json | undefined)
  if (!part || !detail) return undefined
  const [, key, what, which, step] = part
  const me = store['/api/me'] as User

  if (!what && method === 'GET') {
    const page = store[`/api/departments/${key}/page`] as SitePage | undefined
    const items = (store[`/api/departments/${key}/items`] as { data: Item[] } | undefined)?.data ?? []
    const runs = (store['/api/team-runs'] as { data: { department: string; status: string }[] } | undefined)?.data ?? []
    return {
      ...detail,
      page: page && (page.draft || page.published) ? { published_at: page.published_at, has_draft: page.draft !== null } : null,
      counts: {
        board: items.length, files: items.filter((i) => i.kind === 'file').length,
        knowledge: knowledge?.data.filter((k) => k.department === key).length ?? 0,
        runs_review: runs.filter((r) => r.department === key && r.status === 'review').length,
      },
    }
  }
  if (what === 'handbook' && method === 'PUT') {
    detail.handbook = { body: String(input.body ?? ''), updated_at: madeAt, updated_by: me.name }
    return { handbook: detail.handbook }
  }
  if (what === 'page' && method !== 'GET') {
    const page = store[`/api/departments/${key}/page`] as SitePage
    page.version++
    if (method === 'PUT') page.draft = input.text as SitePage['draft']
    if (which === 'publish') Object.assign(page, { published: page.draft ?? page.published, draft: null, published_at: madeAt, published_by: me.name })
    if (which === 'revert') Object.assign(page, { published: null, draft: null, published_at: null, published_by: null })
    return page
  }
  if (what === 'access' && method === 'PUT') {
    const member = (store[path.replace(/\/\d+$/, '')] as { data: Member[] }).data.find((m) => m.user_id === Number(which))
    if (!member) throw new ApiError(404, { message: 'Deze persoon staat niet in de testversie.' })
    member.level = (input.level ?? null) as Level | null
    return { data: member }
  }
  if (what === 'items' && method === 'GET' && query.get('deleted')) return { data: [...removed.values()].filter((r) => r.key === key).reverse().map((r): DeletedItem => ({ ...r.item, deleted_at: r.at })) }
  if (what === 'items' && method !== 'GET') return changeItem(store, madeAt, key, which ? Number(which) : null, method, step, input, me.name)
  return undefined
}

/** Deleted cards wait here until the page is loaded again. */
const removed = new Map<number, { key: string; item: Item; at: string }>()

function changeItem(store: Store, madeAt: string, key: string, id: number | null, method: string, step: string | undefined, input: Json, by: string): unknown {
  const list = store[`/api/departments/${key}/items`] as { data: Item[] }
  if (id === null) {
    const file = input.file instanceof File ? input.file : null
    const status = (input.status ?? 'idea') as ItemStatus
    const item: Item = {
      id: 1 + Math.max(9999, ...itemsOf(store, key).map((i) => i.id), ...removed.keys()),
      kind: input.kind as Item['kind'], title: String(input.title), body: (input.body as string | undefined) ?? null, url: (input.url as string | undefined) ?? null,
      file: file && { name: file.name, size: file.size, mime: file.type }, status, position: inColumn(list.data, status).length, created_by: by, updated_at: madeAt,
    }
    list.data.push(item)
    return { data: item }
  }
  const back = removed.get(id)
  if (step === 'restore' && back) {
    removed.delete(id)
    list.data.push(back.item)
    return { data: back.item }
  }
  const item = list.data.find((i) => i.id === id)
  if (!item) throw new ApiError(404, { message: 'Deze kaart bestaat niet meer.' })
  if (method === 'DELETE') {
    removed.set(id, { key, item, at: madeAt })
    list.data = list.data.filter((i) => i !== item)
    return null
  }
  const { position, status, ...words } = input
  Object.assign(item, words, Object.keys(words).length > 0 && { updated_at: madeAt })
  if (status !== undefined || position !== undefined) list.data = placeAt(list.data, id, (status ?? item.status) as ItemStatus, Number(position ?? Infinity))
  return { data: list.data.find((i) => i.id === id) }
}
