/** What the site remembers during one visit (this tab). Any failure of the storage counts as "nothing known". */
const read = (key: string) => { try { return sessionStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { sessionStorage.setItem(key, value) } catch { /* a private window */ } }

const OPENED = 'bd_opened'
const PLACE = 'bd_place'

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
