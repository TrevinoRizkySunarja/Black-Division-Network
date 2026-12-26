import { LEVEL_HELP, LEVEL_LABEL, LEVELS, NO_LEVEL } from '../levels'

/** What the levels mean. */
export function Legend() {
  return (
    <dl className="grid h-fit gap-3 text-sm">
      <div><dt className="font-medium">{NO_LEVEL}</dt><dd className="text-soft">ziet dat de afdeling bestaat, met een slot</dd></div>
      {LEVELS.map((l) => <div key={l}><dt className="font-medium">{LEVEL_LABEL[l]}</dt><dd className="text-soft">{LEVEL_HELP[l]}</dd></div>)}
    </dl>
  )
}
