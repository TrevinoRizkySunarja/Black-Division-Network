import { ROLES } from '../../../worlds/worlds'
import { DEPARTMENTS, type DeptKey } from '../../layout'
import type { ExplorerAgent } from '../DepartmentPanel'

/** A team of five per department, for the dev-only labs. Not the register: the portal gets that from the API. */
export const CATALOGUE = Object.fromEntries(DEPARTMENTS.map((dept) => [dept.key, ROLES.map((role, i): ExplorerAgent => ({
  key: `${dept.key}_${role.key}`, name: role.name, job: `Voorbeeld van een taak voor ${dept.name}.`,
  status: dept.key === 'chatbots' && i < 3 ? 'running' : 'ready', locked: i < 3, enabled: true,
}))])) as Record<DeptKey, ExplorerAgent[]>
