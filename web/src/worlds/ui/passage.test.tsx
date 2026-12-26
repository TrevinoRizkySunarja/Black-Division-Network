import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { enterWorld } from './passage'

/** jsdom has no animations: these are over at once. */
const animate = vi.fn(() => ({ finished: Promise.resolve(), pause() {}, play() {} }) as unknown as Animation)

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate
  delete (Element.prototype as Partial<Element>).getAnimations
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

it('changes the page at once in a browser without animations', async () => {
  const change = vi.fn()
  await enterWorld('ads', {}, change)
  expect(change).toHaveBeenCalledTimes(1)
  expect(document.querySelector('.passage')).toBeNull()
})

it('changes the page once, hides its copy from everybody who listens, and cleans up', async () => {
  Element.prototype.animate = animate
  Element.prototype.getAnimations = () => []
  let hidden: string | null | undefined
  const change = vi.fn(() => {
    hidden = document.querySelector('.passage')?.getAttribute('aria-hidden')
    const root = document.createElement('div')
    root.id = 'root'
    root.innerHTML = '<main class="wp" data-world="ads"></main>'
    document.body.append(root)
  })
  const first = enterWorld('ads', {}, change)
  // a second click while the first is on its way does nothing
  const second = vi.fn()
  await enterWorld('books', {}, second)
  await first
  expect(change).toHaveBeenCalledTimes(1)
  expect(second).not.toHaveBeenCalled()
  expect(hidden).toBe('true')
  expect(document.querySelector('.passage')).toBeNull()
  expect(document.documentElement.hasAttribute('data-passage')).toBe(false)
}, 15000)
