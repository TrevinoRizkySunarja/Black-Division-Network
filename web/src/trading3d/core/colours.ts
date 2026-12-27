import type { Role } from '../../worlds/worlds'

/** The green and red of the Trading world: up and down. Never without a word or a sign next to them. */
export const UP = '#3DDC97'
export const DOWN = '#FF6B5E'
/** indicator lines, in order */
export const LINES = ['#F3EEDF', '#86C5FF', '#F2B04A']
/** The lamp of every scout, so you can follow one across the stage. */
export const TINT: Record<Role, string> = {
  tracker: '#86C5FF',
  predictor: '#C3A6FF',
  commander: '#FFCB6B',
  maker: '#F3EEDF',
  reflector: '#7FF0E4',
}
