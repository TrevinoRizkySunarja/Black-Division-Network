import { lazy } from 'react'

/**
 * The scene parts for use inside <Stage>. Import these (not the files themselves) from pages, so three.js stays
 * in the lazy chunk.
 */
export const HQScene = lazy(() => import('./hq/HQScene').then((m) => ({ default: m.HQScene })))
export const CameraRig = lazy(() => import('./camera/CameraRig').then((m) => ({ default: m.CameraRig })))
