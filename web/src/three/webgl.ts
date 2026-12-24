/** three.js 0.187 needs WebGL 2. Safe to call anywhere: any failure counts as "no". */
export function supportsWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return false
    // Browsers cap the number of live contexts, so give this one back straight away.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
