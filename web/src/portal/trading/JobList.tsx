import { Link } from 'react-router'
import { formatTime } from '../types'
import { Loading, Notice } from '../ui'
import { useJobs } from './api'
import type { Job } from './types'
import { JobTag } from './ui'

/** Earlier jobs, newest first. */
export function JobList({ title, kinds, base, empty }: { title: string; kinds: Job['kind'][]; base: string; empty: string }) {
  const { jobs, failed, more, older } = useJobs(kinds)
  return (
    <section aria-label={title}>
      <h3 className="mb-3 text-lg font-semibold">{title}</h3>
      {failed && <div className="mb-3"><Notice tone="danger">{jobs ? 'Geen verbinding. Dit is de laatst bekende stand.' : 'De lijst laadt niet. We proberen het zo opnieuw.'}</Notice></div>}
      {!jobs && !failed && <Loading rows={2} />}
      {jobs && (
        <ul role="list" className="pt-rows">
          {jobs.map((j) => (
            <li key={j.uuid} className="wd-run">
              <Link to={`${base}/${j.uuid}`} className="pt-stretch font-medium [overflow-wrap:anywhere]">{j.title}</Link>
              <JobTag status={j.status} />
              <time dateTime={j.created_at} className="pt-meta">{formatTime(j.created_at)}</time>
            </li>
          ))}
          {jobs.length === 0 && <li className="pt-empty">{empty}</li>}
        </ul>
      )}
      {more && <p className="mt-3"><button type="button" className="p-button-ghost" onClick={older}>Ouder</button></p>}
    </section>
  )
}
