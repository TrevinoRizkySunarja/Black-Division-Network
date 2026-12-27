import * as THREE from 'three'
import type { Role } from '../../worlds/worlds'
import { TINT, UP, DOWN, LINES } from '../core/colours'

const c = (hex: string) => new THREE.Color(hex)
/** The colours of the page, as light. */
/** a shade deeper than on the page: light bleaches */
export const up = c(UP).lerp(c('#00e58a'), 0.5)
export const down = c(DOWN).lerp(c('#ff1a10'), 0.6)
export const bone = c('#ECE9E1')
export const lines = LINES.map(c)
export const tint = Object.fromEntries(Object.entries(TINT).map(([k, v]) => [k, c(v)])) as Record<Role, THREE.Color>
