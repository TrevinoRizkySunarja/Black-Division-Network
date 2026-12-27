import { useCallback, useEffect, useState } from 'react'
import { ApiError, apiFetch, fieldErrors } from '../../lib/api'
import type { Paginated } from '../types'
import { usePolling } from '../usePolling'
import type { Job, Libraries, LibraryName, Pilot, Settings, TestInput } from './types'

/** Why something is not there: the server does not have it (yet), or it could not be reached. */
export type Problem = 'missing' | 'failed'
export const problemOf = (err: unknown): Problem => (err instanceof ApiError && err.status === 404 ? 'missing' : 'failed')

// ---- learning material: the same for everybody and only new after a release, so one answer per tab is enough ----
const library = new Map<LibraryName, unknown>()
/** Only for tests. */
export const forgetLibrary = () => library.clear()

/** One file of the learning material, with a way to try again. */
export function useLibrary<K extends LibraryName>(name: K) {
  const [data, setData] = useState<Libraries[K] | null>(() => (library.get(name) as Libraries[K] | undefined) ?? null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (library.has(name)) return
    let here = true
    apiFetch<Libraries[K]>(`/api/trading/library/${name}`).then(
      (answer) => { library.set(name, answer); if (here) { setData(answer); setProblem(null) } },
      (err) => { if (here) setProblem(problemOf(err)) },
    )
    return () => { here = false }
  }, [name, turn])
  return { data, problem, retry: () => { setProblem(null); setTurn((n) => n + 1) } }
}

// ---- jobs: a trial run of the Pilot or a test of a rule ----
export const isBusy = (job: Pick<Job, 'status'>) => job.status === 'queued' || job.status === 'running'
const JOB_MS = 3_000
const LIST_MS = 10_000

export function useJob(uuid: string) {
  const [job, setJob] = useState<Job | null>(null)
  const [at, setAt] = useState<Date | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const load = useCallback(async () => {
    try {
      setJob((await apiFetch<{ data: Job }>(`/api/trading/jobs/${encodeURIComponent(uuid)}`)).data)
      setAt(new Date())
      setProblem(null)
    } catch (err) {
      setProblem(problemOf(err))
    }
  }, [uuid])
  usePolling(load, (job && isBusy(job)) || (!job && problem === 'failed') ? JOB_MS : null)
  return { job, at, problem }
}

/** The jobs of these kinds, newest first. */
export function useJobs(kinds: Job['kind'][]) {
  const key = kinds.join()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [pages, setPages] = useState(1)
  const [more, setMore] = useState(false)
  const load = useCallback(async () => {
    try {
      const all = await Promise.all(key.split(',').flatMap((kind) => Array.from({ length: pages }, (_, i) => apiFetch<Paginated<Job>>(`/api/trading/jobs?kind=${kind}&page=${i + 1}`))))
      setJobs([...new Map(all.flatMap((p) => p.data).map((j) => [j.uuid, j])).values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)))
      setMore(all.some((p) => p.last_page > pages))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [key, pages])
  usePolling(load, failed || jobs?.some(isBusy) ? LIST_MS : null)
  return { jobs, failed, more, older: () => setPages((n) => n + 1) }
}

export type NewJob = { kind: 'trial'; title: string; input: Settings } | { kind: 'test'; title: string; input: TestInput }
export const startJob = async (job: NewJob) => (await apiFetch<{ data: Job }>('/api/trading/jobs', { method: 'POST', json: job })).data

/** What went wrong, in words, with what it means for the person. */
export function jobError(err: unknown): string {
  const fields = Object.values(fieldErrors(err))
  if (fields.length > 0) return fields[0]
  const status = err instanceof ApiError ? err.status : 0
  if (status === 429) return 'Er draaien al twee proeven, of je hebt er dit uur al twintig gestart. Deze is niet gestart; probeer het straks opnieuw.'
  if (status === 403) return 'Geen toegang: je mag hier meekijken, maar geen proef starten.'
  if (status === 503) return 'De agents zijn nu niet bereikbaar. Er is niets gestart; probeer het straks opnieuw.'
  if (status === 0) return 'De verbinding viel weg. Kijk eerst in de lijst of je proef is aangekomen voordat je hem opnieuw start.'
  return 'Starten lukte niet. Probeer het opnieuw.'
}

// ---- the Pilot ----
export const getPilot = () => apiFetch<Pilot>('/api/trading/pilot')
export function pilotError(err: unknown): string {
  const fields = Object.values(fieldErrors(err))
  if (fields.length > 0) return fields[0]
  const status = err instanceof ApiError ? err.status : 0
  if (status === 403) return 'Geen toegang: alleen wie Trading leidt, mag dit.'
  if (status === 409) return 'Iemand anders was net eerder. Hieronder staat de nieuwe stand; kijk of je keuze nog klopt.'
  if (status === 429) return 'Dat ging te vaak achter elkaar. Probeer het later opnieuw.'
  return 'Dat lukte niet. Er is niets veranderd; probeer het opnieuw.'
}
