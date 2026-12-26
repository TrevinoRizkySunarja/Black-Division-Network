import type { Role } from './types'

export const ROLE_LABEL: Record<Role, string> = { viewer: 'Kijker', manager: 'Manager', director: 'Directie', owner: 'Eigenaar' }
/** Owner and director lead every department; that comes with the role. */
export const leadsAll = (role: Role) => role === 'owner' || role === 'director'
