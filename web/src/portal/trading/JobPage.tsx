import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { formatTime } from '../types'
import { LiveState, Loading, Notice, TabHead } from '../ui'
import { isBusy, useJob } from './api'
import type { Job } from './types'
import { useTitle } from './hooks'
import { JobTag } from './ui'

type Props<J extends Job> = {
  uuid: string
  back: { to: string; label: string }
  /** What is going on while the reader waits. */
  waiting: string
  is: (job: Job) => job is J
  children: (job: J) => ReactNode
}

/** One job: in the queue, busy with how far it is, failed with the reason, or done with its report. */
export function JobPage<J extends Job>({ uuid, back, waiting, is, children }: Props<J>) {
  const { job, at, problem } = useJob(uuid)
  const again = useLocation().state as { said?: string } | null
  useTitle(job?.title)
  const wrong = job && !is(job)
  const part = Math.min(1, Math.max(0, job?.progress ?? 0))
  const percent = Math.round(part * 100)
  return (
    <>
      <p className="tr-noprint -mb-4"><Link to={back.to} className="pt-quiet -ml-3 inline-flex items-center">{back.label}</Link></p>
      {(wrong || (!job && problem === 'missing')) && <Notice tone="danger">Deze proef bestaat niet, of hoort ergens anders bij.</Notice>}
      {!job && problem === 'failed' && <Notice tone="danger">Laden lukte niet. We proberen het elke paar seconden opnieuw.</Notice>}
      {!job && !problem && <Loading tall />}
      {job && !wrong && (
        <>
          <TabHead title={job.title} sub={`Gestart ${formatTime(job.created_at)}${job.by ? ` door ${job.by}` : ''}.`}>
            {isBusy(job) ? <LiveState at={at} stale={problem !== null} /> : <JobTag status={job.status} />}
          </TabHead>
          {again?.said && isBusy(job) && <Notice>{again.said}</Notice>}
          {isBusy(job) && (
            <div className="p-card pt-key grid gap-3">
              <p role="status" className="text-lg font-medium">{job.status === 'queued' ? 'In de wacht. Hij begint zodra er plek is.' : waiting}</p>
              <div role="progressbar" aria-label="Voortgang" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-line-strong">
                <div className="h-full origin-left rounded-full bg-signal transition-transform duration-[var(--bd-dur-ticker-update)]" style={{ transform: `scaleX(${part})` }} />
              </div>
              <p className="text-sm text-muted">{percent}% klaar. Je kunt deze pagina sluiten; de proef gaat door en het rapport blijft bewaard.</p>
            </div>
          )}
          {job.status === 'failed' && (
            <div className="p-card grid gap-2">
              <h3 className="text-lg font-semibold">Deze proef is niet afgemaakt</h3>
              <p className="text-pretty text-soft">{job.error ?? 'De agents gaven geen reden door.'}</p>
              <p className="text-sm text-muted">Er is niets veranderd aan de Pilot of het lab. Je kunt dezelfde proef opnieuw starten.</p>
            </div>
          )}
          {job.status === 'done' && (job.result ? is(job) && children(job) : <Notice tone="danger">Deze proef is klaar, maar het rapport ontbreekt.</Notice>)}
        </>
      )}
    </>
  )
}
