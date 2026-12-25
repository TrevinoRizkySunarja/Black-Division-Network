import { WORLDS, type WorldKey } from '../worlds'

/**
 * Going into a world: its light fills the window, the page changes behind it, and the light thins out over the new
 * page. The sheet of light hangs on <body>, so it outlives the page that made it.
 */
export function flood(key: WorldKey, change: () => void, wait = 520) {
  const world = WORLDS.find((w) => w.key === key)!
  const sheet = document.createElement('div')
  sheet.className = 'w-flood'
  sheet.setAttribute('aria-hidden', 'true')
  sheet.style.setProperty('--a', world.accent)
  sheet.style.setProperty('--l', world.light)
  document.body.append(sheet)
  const gone = () => sheet.remove()
  if (typeof sheet.animate !== 'function') { gone(); change(); return }
  sheet.animate(
    [{ opacity: 0, transform: 'scale(0.55)' }, { opacity: 1, transform: 'scale(1)' }],
    { duration: 380, delay: wait - 260, easing: 'cubic-bezier(0.5,0,0.75,0)', fill: 'both' },
  ).finished.then(() => {
    change()
    // two frames, so the new page has been laid out before the light goes
    requestAnimationFrame(() => requestAnimationFrame(() => {
      sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 620, delay: 80, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'both' }).finished.then(gone, gone)
    }))
  }, () => { gone(); change() })
}
