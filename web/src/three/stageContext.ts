import { createContext, useContext } from 'react'

/** What the Stage tells the scene: is it on screen, and may it move by itself? */
export type StageInfo = { active: boolean; reducedMotion: boolean }
export const StageContext = createContext<StageInfo>({ active: true, reducedMotion: false })
export const useStage = () => useContext(StageContext)
