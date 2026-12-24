/** Same height as the explorer (picture plus eight buttons), so the page stands still when the 3D arrives. */
export function HeadquartersWait({ text = 'Hoofdkantoor laden…' }: { text?: string }) {
  return (
    <div className="pt-hq @container">
      <div className="grid h-(--explorer-h) place-items-center rounded-panel border border-line bg-void">
        <p className="text-sm text-muted">{text}</p>
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line @3xl:grid-cols-4 @min-[72rem]:grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="min-h-14 bg-panel" />)}
      </div>
    </div>
  )
}
