import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { prefersReducedMotion } from '../../three/motion'
import { roomNow, usesPhone } from '../film/cover'
import type { Film } from '../film/store'
import { DIVE } from '../film/store'
import { placeOf } from '../film/visit'
import { knownText, publishedText } from '../text'
import { WORLDS, type WorldKey } from '../worlds'

/**
 * The way from the film to the page of a world, from page to page, and back. While it is on its way the top of the
 * page hangs over everything as a copy (`.passage`, on <body>), made from the same component as the page itself. It
 * moves; the page changes behind it; and when the page has drawn its own first frame the copy is taken away and nobody
 * sees the difference. Everything that moves is opacity or transform, so a slow computer keeps up as well.
 */
export type WayIn = {
  /** the name of the world as it stands on screen now; it travels to its place on the page */
  title?: Element | null
  /** the picture at the foot of a page: it grows into the next page */
  door?: Element | null
}

const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const THROUGH = 'cubic-bezier(0.45, 0, 0.15, 1)'
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))
const frames = (n: number): Promise<void> => new Promise((r) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : r()); step() })
/** Nothing may keep a visitor from the page: not a picture that fails, not a frame that never comes. */
const atMost = <T,>(ms: number, work: Promise<T>): Promise<T | void> => Promise.race([work.catch(() => {}), wait(ms)])

/* ------------------------------------------------------------------ ready before the click */

const pictures = new Map<string, Promise<HTMLImageElement>>()
const coverOf = (key: WorldKey) => `${import.meta.env.BASE_URL}worlds/${key}/${usesPhone(window.innerWidth, window.innerHeight) ? 'cover-phone' : 'cover'}.webp`
function picture(key: WorldKey): Promise<HTMLImageElement> {
  const src = coverOf(key)
  const known = pictures.get(src)
  if (known) return known
  const img = new Image()
  img.src = src
  const loading = (typeof img.decode === 'function' ? img.decode() : Promise.resolve()).then(() => img)
  pictures.set(src, loading)
  loading.catch(() => pictures.delete(src))
  return loading
}
const hero = () => import('../WorldHero')
const page = () => import('../../site/WorldRoute')

/** Fetches what the page of this world needs: its picture, its code and its text. */
export function prepare(key: WorldKey) {
  picture(key).catch(() => {})
  // without a network the link still works the plain way
  Promise.all([hero(), page()]).catch(() => {})
  void publishedText(key)
}

/* ------------------------------------------------------------------ the film, when it is there */

let stage: Film | null = null
export function onStage(film: Film | null) { stage = film }

/** Whether a passage is on its way, and to which world the visitor goes back. */
let busy = false
function setBusy(on: boolean) {
  busy = on
  // the chat button steps aside, it would stand on the picture
  document.documentElement.toggleAttribute('data-passage', on)
}
let coming: WorldKey | null = null
/** For the film that is about to start: the world whose page the visitor just left. */
export const comingFrom = () => coming

/* ------------------------------------------------------------------ the copy */

type Copy = { root: HTMLElement; veil: HTMLElement; scene: HTMLElement; ready: Promise<HTMLImageElement>; layer: HTMLElement; title: HTMLElement; rest: HTMLElement[]; hero: HTMLElement; remove: () => void }

async function copy(key: WorldKey): Promise<Copy> {
  const { WorldHero, actionsOf, colours } = await hero()
  const world = WORLDS.find((w) => w.key === key)!
  const labels = actionsOf(prefersReducedMotion())
  const root = document.createElement('div')
  root.className = 'passage site site-night'
  root.setAttribute('aria-hidden', 'true')
  root.inert = true
  document.body.append(root)
  const react = createRoot(root)
  flushSync(() => react.render(
    <>
      <div className="passage-veil" />
      <div className="wp" style={colours(world)}>
        <WorldHero worldKey={key} line={knownText(key).line}>
          {world.forSale && <span className="wp-button">{labels.contact}</span>}
          <span className="wp-quiet">{labels.motion}</span>
        </WorldHero>
      </div>
    </>,
  ))
  const get = (s: string) => root.querySelector<HTMLElement>(s)!
  // the picture that was fetched and decoded before, so it is there in the first frame it is asked for
  const scene = get('.wp-scene')
  const holder = document.createElement('div')
  scene.after(holder)
  holder.className = 'wp-scene'
  const layer = document.createElement('div')
  layer.className = 'wp-layer'
  holder.append(layer)
  scene.remove()
  const ready = picture(key).then((img) => { layer.replaceChildren(img); return img })
  return {
    root, veil: get('.passage-veil'), hero: get('.wp-hero'), scene: holder, layer, ready, title: get('h1'),
    rest: [...root.querySelectorAll<HTMLElement>('.wp-status, .wp-line, .wp-actions')],
    remove: () => { root.remove(); window.setTimeout(() => react.unmount()) },
  }
}

const play = (el: Element, from: Keyframe, to: Keyframe, duration: number, delay = 0, easing = OUT, pseudoElement?: string) =>
  el.animate([from, to], { duration, delay, easing, fill: 'both', pseudoElement })
const fade = (el: Element, from: number, to: number, duration: number, delay = 0, pseudoElement?: string) => play(el, { opacity: from }, { opacity: to }, duration, delay, 'linear', pseudoElement)

const linesOf = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return new Set([...range.getClientRects()].map((r) => Math.round(r.top / 8))).size }
const widthOf = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect().width || 1 }
const sizeOf = (el: Element) => parseFloat(getComputedStyle(el).fontSize)

/** The name leaves its old place and lands on the new one. Set in another number of lines, it changes over on the way. */
function fly(from: Element, to: HTMLElement, duration: number, taken = () => {}) {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  if (a.width < 2 || a.bottom < 0 || a.top > window.innerHeight) { fade(to, 0, 1, 260, duration * 0.4); taken(); return }
  const same = linesOf(from) === linesOf(to)
  // the letters are cut for their size, so the width of the name says more than the size of the font
  const scale = same ? widthOf(from) / widthOf(to) : sizeOf(from) / sizeOf(to)
  to.style.transformOrigin = '0 100%'
  const flight = play(to, { transform: `translate(${a.left - b.left}px, ${a.bottom - b.bottom}px) scale(${scale})` }, { transform: 'none' }, duration, 0, THROUGH)
  if (!same) { fade(to, 0, 1, 180, 40); taken(); return }
  // both stand on the same spot until the browser has really drawn the new one, or the name would blink on a slow computer
  flight.pause()
  void frames(3).then(() => { (from as HTMLElement).style.visibility = 'hidden'; taken(); flight.play() })
}

let rehearsed = false
/**
 * The first time a browser draws the copy it has to build its own programs for it, which can take a quarter of a second.
 * So it is drawn once, as good as invisible, while the visitor looks at the first scene.
 */
export async function rehearse(key: WorldKey) {
  if (rehearsed || busy || typeof document.body.animate !== 'function') return
  rehearsed = true
  try {
    prepare(key)
    const over = await copy(key)
    over.root.style.opacity = '0.004'
    await atMost(3000, over.ready)
    const parts = [over.scene, over.title, ...over.rest]
    parts.forEach((el) => play(el, { opacity: 0.5, transform: 'scale(1.01)' }, { opacity: 0.9, transform: 'none' }, 120))
    fade(over.hero, 0.5, 1, 120, 0, '::after')
    await wait(140)
    over.remove()
  } catch { /* then the first time is a little slower */ }
}

/* ------------------------------------------------------------------ in */

/** Goes to the page of a world. `change` tells the router; it is called once the picture of the page fills the window. */
export async function enterWorld(key: WorldKey, way: WayIn, change: () => void): Promise<void> {
  if (busy) return
  if (typeof document.body.animate !== 'function') { change(); return }
  setBusy(true)
  prepare(key)
  let changed = false
  const go = () => { if (!changed) { changed = true; change() } }
  let over: Copy | null = null
  try {
    // the code of the page is almost always here already; if not, the film goes dark meanwhile
    const still = prefersReducedMotion()
    const film = !still && stage && stage.state.layer.scene === key && !stage.cut && !stage.state.transition ? stage : null
    film?.dive(key)
    over = await copy(key)
    const { scene, title, rest, veil, ready } = over
    if (still) {
      over.root.style.opacity = '0'
      await atMost(1500, ready)
      await fade(over.root, 0, 1, 200).finished
    } else {
      const from = film ? DIVE * 1000 : 420
      fade(over.hero, 0, 1, from * 0.8, 0, '::after')
      rest.forEach((el, i) => play(el, { opacity: 0, transform: 'translateY(0.75rem)' }, { opacity: 1, transform: 'none' }, 300, from * 0.6 + i * 60))
      if (way.title) fly(way.title, title, from + 60, () => film?.hush())
      else { film?.hush(); fade(title, 0, 1, 260, from * 0.5) }
      scene.style.opacity = '0'
      if (film) veil.style.opacity = '0'
      else if (way.door) grow(way.door, over, from)
      else fade(veil, 0, 1, 170)
      await atMost(2500, ready)
      if (film) {
        // the camera has to be in the shot of the picture first
        const left = (1 - (film.enter?.t ?? 1)) * from
        await fade(scene, 0, 1, 200, Math.max(0, left - 200)).finished
      } else if (way.door) await wait(from)
      else await play(scene, { opacity: 0, transform: 'scale(1.045)' }, { opacity: 1, transform: 'none' }, 340).finished
    }
    go()
    await arrival(key)
  } catch {
    // whatever happened, the visitor gets the page
  } finally {
    go()
    await leave(over)
    setBusy(false)
  }
}

/** The picture at the foot of the page takes the window. Its own frame stands still inside, so it never stretches. */
function grow(door: Element, { veil, scene, ready }: Copy, duration: number) {
  const r = door.getBoundingClientRect()
  const [w, h] = [document.documentElement.clientWidth, window.innerHeight]
  const [top, bottom] = [Math.max(0, r.top), Math.max(0, h - r.bottom)]
  // as good as invisible until the picture is drawn: the door itself is still under it
  scene.style.opacity = '0.004'
  void ready.then(() => frames(2)).catch(() => {}).then(() => { scene.style.opacity = '1' })
  play(scene, { clipPath: `inset(${top}px 0 ${bottom}px 0)` }, { clipPath: 'inset(0 0 0 0)' }, duration, 0, THROUGH)
  void ready.then((image) => {
    // object-fit: cover, in the door and in the window
    const ratio = image.naturalWidth / image.naturalHeight || w / h
    const wide = (bw: number, bh: number) => Math.max(bw, bh * ratio)
    const scale = wide(r.width, r.height) / wide(w, h) / roomNow()
    play(image, { transform: `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height / 2 - h / 2}px) scale(${scale})` }, { transform: 'none' }, duration, 0, THROUGH)
  }, () => {})
  fade(veil, 0, 1, duration * 0.6)
}

/** Until the page behind the copy has drawn its own picture. */
async function arrival(key: WorldKey) {
  const at = () => document.querySelector<HTMLElement>(`#root main.wp[data-world="${key}"]`)
  for (const until = performance.now() + 4000; !at() && performance.now() < until;) await frames(1)
  const img = at()?.querySelector<HTMLImageElement>('.wp-hero img')
  if (img) await atMost(1500, img.decode())
  await frames(2)
}

/** The copy goes. Over the same picture at once; over anything else it dissolves. */
async function leave(over: Copy | null) {
  if (!over) return
  const same = window.scrollY < 2 && !!document.querySelector('#root main.wp')
  try {
    // the texts may still be on their way
    if (same) await atMost(900, Promise.all(over.root.getAnimations({ subtree: true }).filter((a) => (a.effect?.getComputedTiming().endTime as number) < 5000).map((a) => a.finished)))
    else await fade(over.root, 1, 0, 240).finished
  } catch { /* it goes anyway */ }
  over.remove()
}

/* ------------------------------------------------------------------ back */

/** From the page of a world to the film: the page's own texts go, its picture stays, and the film opens on that picture. */
async function backToFilm(key: WorldKey, change: () => void): Promise<void> {
  setBusy(true)
  let over: Copy | null = null
  let changed = false
  const go = () => { if (!changed) { changed = true; change() } }
  try {
    const still = prefersReducedMotion()
    const atTop = window.scrollY < 2
    over = await copy(key)
    const { hero: top, scene, layer, title, rest, veil, ready } = over
    over.root.style.opacity = '0'
    if (still) {
      over.root.replaceChildren(veil)
      await fade(over.root, 0, 1, 150).finished
    } else {
      const gone = [title, ...rest]
      if (atTop) {
        // the page may show its moving picture, so the still one comes over it, in the same place
        const moved = document.querySelector<HTMLElement>('#root .wp-hero .wp-layer')?.style.transform
        if (moved) play(layer, { transform: moved }, { transform: 'translate3d(0, 0, 0)' }, 320, 60)
        await atMost(400, ready)
        await frames(1)
        fade(over.root, 0, 1, 110)
        gone.forEach((el) => fade(el, 1, 0, 150, 60))
        fade(top, 1, 0, 200, 60, '::after')
        await wait(230)
      } else {
        gone.forEach((el) => { el.style.opacity = '0' })
        fade(top, 0, 0, 1, 0, '::after')
        over.root.style.opacity = '1'
        fade(veil, 0, 1, 130)
        await atMost(400, ready)
        await fade(scene, 0, 1, 190, 60).finished
      }
      coming = key
    }
    go()
    const place = () => document.querySelector(still ? '#root .w-film' : '#root .w-poster[data-ready]')
    for (const until = performance.now() + 1500; !place() && performance.now() < until;) await frames(1)
    await frames(2)
  } catch {
    // the page changes anyway
  } finally {
    go()
    // the film shows the same picture now, or it starts somewhere else
    if (over && document.querySelector('#root .w-poster[data-ready]')) over.remove()
    else await leave(over)
    coming = null
    setBusy(false)
  }
}

/* ------------------------------------------------------------------ the browser's own back and forward */

const base = import.meta.env.BASE_URL.replace(/\/$/, '')
const pathNow = () => window.location.pathname.slice(base.length).replace(/\/$/, '') || '/'
const worldOf = (path: string): WorldKey | null => WORLDS.find((w) => path === `/diensten/${w.key}`)?.key ?? null
/** The page that is on screen, which is not the address while the browser has just moved. */
const shown = () => document.querySelector<HTMLElement>('#root main.wp[data-world]')?.dataset.world as WorldKey | undefined
let again = false

/**
 * The router changes the page the moment the browser goes back. Between the film and the pages of the worlds the
 * passage comes first, and the router hears of it when the picture is in place. Must be called before the router starts.
 */
export function watchBack() {
  window.addEventListener('popstate', (e) => {
    if (again) return
    if (busy) { e.stopImmediatePropagation(); return }
    const from = shown()
    const to = pathNow()
    const world = worldOf(to)
    const home = !!document.querySelector('#root .w-film')
    // a phone that swipes back shows its own movement
    if ((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition || typeof document.body.animate !== 'function') return
    if (!((from && to === '/' && !window.location.hash) || (world && (home || (from && from !== world))))) return
    e.stopImmediatePropagation()
    const change = () => {
      again = true
      try { window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state })) } finally { again = false }
    }
    if (!world) void backToFilm(from!, change)
    else if (placeOf() > 2) void through(change, world)
    else void enterWorld(world, { title: home ? document.getElementById(`w-${world}`) : null }, change)
  }, true)
}

/** To a page the visitor had scrolled down: dark, and out of the dark. */
async function through(change: () => void, key: WorldKey) {
  setBusy(true)
  const veil = document.createElement('div')
  veil.className = 'passage passage-veil'
  document.body.append(veil)
  try {
    await fade(veil, 0, 1, 150).finished
    change()
    await arrival(key)
    await fade(veil, 1, 0, 240).finished
  } catch { change() } finally { veil.remove(); setBusy(false) }
}
