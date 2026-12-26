import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { sectionPath, useSection } from './section'

/** Trading has a desk and a lab where the others have assignments. An address of the wrong kind goes to the overview. */
export function ForTrading({ children }: { children: ReactNode }) {
  const { department } = useSection()
  return department === 'trading' ? children : <Navigate to={sectionPath(department)} replace />
}

export function NotForTrading({ children }: { children: ReactNode }) {
  const { department } = useSection()
  return department === 'trading' ? <Navigate to={sectionPath(department)} replace /> : children
}
