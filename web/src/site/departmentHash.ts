import { DEPARTMENTS, type DeptKey } from '../three/layout'

const PREFIX = '#afdeling='

/** The department in an address like `#afdeling=sales`, or null for anything else. */
export function departmentFromHash(hash: string): DeptKey | null {
  if (!hash.startsWith(PREFIX)) return null
  const key = hash.slice(PREFIX.length)
  return DEPARTMENTS.find((d) => d.key === key)?.key ?? null
}

export const departmentHash = (key: DeptKey | null) => (key ? PREFIX + key : '')
