import { useOutletContext } from 'react-router'
import type { DepartmentDetail, Level } from '../../types'

/** What every tab of a department's section gets from DepartmentSection. */
export type Section = {
  department: string
  name: string
  data: DepartmentDetail
  level: Level
  /** Shows a change at once, without asking the server again. */
  update: (change: (data: DepartmentDetail) => DepartmentDetail) => void
  /** Fetches the numbers in the head and the tabs again, quietly. */
  refresh: () => void
}

export const useSection = () => useOutletContext<Section>()
export const sectionPath = (department: string, tab = '') => `/portal/company/${department}${tab && `/${tab}`}`
export const sectionApi = (department: string, rest = '') => `/api/departments/${encodeURIComponent(department)}${rest}`
