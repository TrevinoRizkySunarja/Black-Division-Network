import { useSearchParams } from 'react-router'
import { reaches } from '../levels'
import { NewRun } from '../../runs/NewRun'
import { RunList } from '../../runs/RunsPage'
import { NEW } from '../../runs/runs'
import { TabHead } from '../../ui'
import { useSection } from './section'

/** The assignments of this department only; ?nieuw opens the form, like on the page of all assignments. */
export function RunsTab() {
  const { department, level } = useSection()
  const [params, setParams] = useSearchParams()
  const canRun = reaches(level, 'edit')
  const open = canRun && params.has(NEW)
  const show = (form: boolean) => setParams(form ? { [NEW]: '' } : {})

  return (
    <>
      <TabHead title="Opdrachten" sub="Vijf agents werken een opdracht na elkaar uit. Daarna keurt een mens het resultaat. Er wordt niets verstuurd.">
        {canRun && !open && <button type="button" className="p-button" onClick={() => show(true)}>Nieuwe opdracht</button>}
      </TabHead>
      {open && <NewRun department={department} fixed onClose={() => show(false)} />}
      <RunList department={department} canRun={canRun} decides={reaches(level, 'lead')} named={false} />
    </>
  )
}
