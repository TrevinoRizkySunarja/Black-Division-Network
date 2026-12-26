import { firstTier } from '../../worlds/film/quality'

/** What the base costs per tier of the film (worlds/film/quality.ts). Phones start at 1, a strong computer at 3. */
export type BaseQuality = {
  /** width of the picture in the water; the wet deck gets one of its own when `deck` is on */
  mirror: number
  deck: boolean
  /** the air is drawn at one part in `fogScale` of the size, in this many steps */
  fogScale: number
  fogSteps: number
  shadowMap: number
  /** samples of the moon's shadow */
  shadowTaps: number
  /** layers of moving light at the water line */
  caustics: number
}
export const BASE_QUALITY: BaseQuality[] = [
  { mirror: 320, deck: false, fogScale: 5, fogSteps: 9, shadowMap: 1024, shadowTaps: 4, caustics: 1 },
  { mirror: 512, deck: false, fogScale: 4, fogSteps: 12, shadowMap: 1024, shadowTaps: 5, caustics: 1 },
  { mirror: 960, deck: true, fogScale: 3, fogSteps: 18, shadowMap: 2048, shadowTaps: 9, caustics: 2 },
  { mirror: 1280, deck: true, fogScale: 2, fogSteps: 24, shadowMap: 2048, shadowTaps: 12, caustics: 2 },
]

/** For places that do not say which tier they want, like the portal. */
export function deviceTier(): number {
  if (typeof window === 'undefined') return 1
  const device = navigator as Navigator & { deviceMemory?: number }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  return firstTier({ coarse, cores: device.hardwareConcurrency ?? 8, memory: device.deviceMemory ?? 8 })
}
