import { Vector2, type WebGLRenderer } from 'three'

const drawn = new Vector2()

/**
 * Two canvases on one page: EffectComposer (@react-three/postprocessing 3.2) keeps the canvas size in one variable
 * for the whole page. It reads the size while rendering and applies it in a later effect, so the first canvas gets
 * the size of the second. Called before every draw; costs one comparison unless the size is wrong. The composer
 * notices the change by itself and resizes its buffers in the same frame.
 */
export function restoreSize(gl: Pick<WebGLRenderer, 'getSize' | 'setSize'>, own: { width: number; height: number }) {
  if (!own.width || !own.height) return
  gl.getSize(drawn)
  if (drawn.x !== own.width || drawn.y !== own.height) gl.setSize(own.width, own.height)
}
