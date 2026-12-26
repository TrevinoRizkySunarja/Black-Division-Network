import type { Level } from '../types'
import { LEVEL_LABEL, LEVELS, NO_LEVEL } from './levels'

/** What one person may do in one department. */
export function LevelSelect({ value, label, disabled, onChange }: { value: Level | null; label: string; disabled?: boolean; onChange: (level: Level | null) => void }) {
  return (
    <select className="p-input" aria-label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange((e.target.value || null) as Level | null)}>
      <option value="">{NO_LEVEL}</option>
      {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
    </select>
  )
}
