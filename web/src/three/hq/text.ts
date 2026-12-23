import * as THREE from 'three'

/**
 * Text in the scene is drawn on canvases with the page's own self-hosted fonts (@fontsource), so it never asks a
 * CDN for anything. The first draw may use a fallback font; whenFontsReady redraws once the real ones are in.
 */
const FONTS = ['600 32px Archivo', '500 22px "IBM Plex Mono"', '500 26px "IBM Plex Sans"']

export function whenFontsReady(redraw: () => void): () => void {
  let live = true
  if (typeof document !== 'undefined' && document.fonts) {
    Promise.all(FONTS.map((f) => document.fonts.load(f))).then(() => { if (live) redraw() }, () => {})
  }
  return () => { live = false }
}

/** `letterSpacing` on a canvas context is missing in older Safari; there the text is just set tighter. */
export function tracking(ctx: CanvasRenderingContext2D, value: string) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = value
}

/** One word on its own texture, for lettering cut into the floor. */
export function textTexture(width = 1024, height = 128) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return {
    texture, width, height,
    draw(word: string) {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)
      ctx.font = `600 ${height * 0.8}px Archivo, sans-serif`
      tracking(ctx, `${height * 0.22}px`)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#fff'
      ctx.fillText(word, width / 2 + height * 0.11, height * 0.54, width * 0.98)
      texture.needsUpdate = true
    },
  }
}
