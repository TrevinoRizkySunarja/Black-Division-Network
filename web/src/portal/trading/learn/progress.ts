import { createContext, useContext } from 'react'

export type Progress = {
  done: Set<string>
  /** False when this person may not record progress, or when it could not be loaded. */
  kept: boolean
  mark: (key: string, done: boolean) => Promise<boolean>
}
export const ProgressContext = createContext<Progress>({ done: new Set(), kept: false, mark: async () => false })
export const useProgress = () => useContext(ProgressContext)
