import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router'
import { apiFetch } from '../../../lib/api'
import { reaches } from '../../company/levels'
import { useSection } from '../../company/section/section'
import { TabHead } from '../../ui'
import { useTitle } from '../hooks'
import { SubNav } from '../ui'
import '../../worlds.css'
import { AssignmentPage, Assignments } from './Assignments'
import { Calculator } from './Calculators'
import { CandlePage, Candles } from './Candles'
import { LessonPage, Lessons, Prices } from './Lessons'
import { Ai, Courses, Services, Videos } from './Material'
import { LEARN, PARTS } from './places'
import { ProgressContext } from './progress'
import { Brokers, RugPulls } from './Safety'
import { Strategies, StrategyPage } from './Strategies'

/** Everything there is to learn about trading here. Each part, lesson, pattern, strategy and assignment has its own address. */
export default function LearnTab() {
  const progress = useOwnProgress(reaches(useSection().level, 'edit'))
  return (
    <ProgressContext value={progress}>
      <SubNav label="Onderdelen van Leren" base={LEARN} items={[{ path: '', label: 'Overzicht' }, ...PARTS]} />
      <Routes>
        <Route index element={<Overview />} />
        <Route path="basics" element={<Lessons />} />
        <Route path="basics/:key" element={<LessonPage />} />
        <Route path="candles" element={<Candles />} />
        <Route path="candles/:key" element={<CandlePage />} />
        <Route path="strategies" element={<Strategies />} />
        <Route path="strategies/:key" element={<StrategyPage />} />
        <Route path="prices" element={<Prices />} />
        <Route path="rugpulls" element={<RugPulls />} />
        <Route path="brokers" element={<Brokers />} />
        <Route path="courses" element={<Courses />} />
        <Route path="videos" element={<Videos />} />
        <Route path="ai" element={<Ai />} />
        <Route path="services" element={<Services />} />
        <Route path="assignments" element={<Assignments />} />
        <Route path="assignments/:key" element={<AssignmentPage />} />
        <Route path="calculators" element={<Calculators />} />
        <Route path="*" element={<Navigate to={LEARN} replace />} />
      </Routes>
    </ProgressContext>
  )
}

/** What this person has done. A reader cannot record it, so for them it only counts while the tab is open. */
function useOwnProgress(may: boolean) {
  const [done, setDone] = useState<Set<string>>(() => new Set())
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let here = true
    apiFetch<{ done: string[] }>('/api/trading/assignments').then((a) => { if (here) { setDone((now) => new Set([...now, ...a.done])); setLoaded(true) } }, () => {})
    return () => { here = false }
  }, [])
  const mark = useCallback(async (key: string, yes: boolean) => {
    setDone((now) => { const next = new Set(now); if (yes) next.add(key); else next.delete(key); return next })
    if (!may) return false
    try {
      setDone(new Set((await apiFetch<{ done: string[] }>(`/api/trading/assignments/${encodeURIComponent(key)}`, { method: 'PUT', json: { done: yes } })).done))
      setLoaded(true)
      return true
    } catch {
      return false
    }
  }, [may])
  return useMemo(() => ({ done, kept: may && loaded, mark }), [done, may, loaded, mark])
}

function Overview() {
  useTitle('Leren')
  return (
    <>
      <TabHead title="Leren" sub="Alles wat je moet weten voordat je iets gelooft over traden. Begin bij de basis, of ga meteen naar wat je zoekt." />
      <ul role="list" className="pt-rows tr-parts">
        {PARTS.map((p) => <li key={p.path}><Link to={`${LEARN}/${p.path}`} className="pt-stretch font-medium">{p.label}</Link><p>{p.about}</p></li>)}
      </ul>
    </>
  )
}

function Calculators() {
  useTitle('Rekenhulp')
  return (
    <>
      <TabHead title="Rekenhulp" sub="Vier sommen die je moet kunnen maken voordat je een trade opent. Wat je invult, blijft op deze pagina." />
      {(['size', 'costs', 'rr', 'loss_recovery'] as const).map((t) => <Calculator key={t} tool={t} />)}
    </>
  )
}
