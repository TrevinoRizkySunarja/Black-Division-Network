/** What the site remembers during one visit (this tab). Any failure of the storage counts as "nothing known". */
const read = (key: string) => { try { return sessionStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { sessionStorage.setItem(key, value) } catch { /* a private window */ } }

const OPENED = 'bd_opened'
const PLACE = 'bd_place'
const PAGE = 'bd_page'

// a fresh visit in a tab that was here before starts at the top; a reload or the way back does not
if ((performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'navigate') {
  try { sessionStorage.removeItem(PLACE); sessionStorage.removeItem(PAGE) } catch { /* a private window */ }
}

/** The opening plays once per visit, and only for someone who arrives at the top. */
export const shouldOpen = (o: { still: boolean; hash: string; scrollY: number }): boolean =>
  !o.still && !o.hash && o.scrollY < 4 && read(OPENED) === null
export const opened = () => write(OPENED, '1')

/** Where the visitor was in the film, in screens, for the way back from a world's page. */
export const leaveAt = (unit: number) => write(PLACE, unit.toFixed(3))
export function placeLeft(): number | null {
  const n = Number(read(PLACE) ?? NaN)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Where the visitor was on a page of a world, per step in the browser's history. The router keeps its key in there. */
const step = () => `${(window.history.state as { key?: string } | null)?.key ?? 'first'}|${window.location.pathname}`
const places = (): Record<string, number> => { try { return JSON.parse(read(PAGE) ?? '{}') } catch { return {} } }
export function keepPlace(at: string, y: number) {
  const recent = Object.entries({ ...places(), [at]: Math.round(y) }).slice(-30)
  write(PAGE, JSON.stringify(Object.fromEntries(recent)))
}
export const placeOf = (at = step()): number => places()[at] ?? 0
export const thisStep = step
