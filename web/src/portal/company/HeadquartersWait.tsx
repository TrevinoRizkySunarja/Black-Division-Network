import { DEPARTMENTS } from '../../three/layout'

/** Same height as the explorer (picture plus a button per department), so the page stands still when the 3D arrives. */
export function HeadquartersWait({ text = 'Hoofdkantoor laden…' }: { text?: string }) {
  return (
    <div className="pt-hq @container">
      <div className="grid h-(--explorer-h) place-items-center rounded-panel border border-line bg-void">
        <p className="text-sm text-muted">{text}</p>
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line @xs:grid-cols-3 @min-[72rem]:grid-cols-9">
        {DEPARTMENTS.map((d) => <span key={d.key} className="min-h-14 bg-panel" />)}
      </div>
    </div>
  )
}
