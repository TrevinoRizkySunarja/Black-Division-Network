import type { Verdict as Value } from '../types'
import { VERDICT_LABEL, VERDICT_RANK } from './lab'

/** The verdict in words, with a mark of two bars. Always neutral: evidence is no reason to cheer. */
export function Verdict({ value, large = false }: { value: Value; large?: boolean }) {
  return (
    <span className="lb-verdict" data-large={large || undefined} data-rank={VERDICT_RANK[value]}>
      <span aria-hidden="true" className="bars"><i /><i /></span>
      {VERDICT_LABEL[value]}
    </span>
  )
}
