import { useLayoutEffect, useRef } from 'react'
import { prefersReducedMotion } from '../three/motion'

/** First count and later changes, as --bd-dur-ticker and --bd-dur-ticker-update. */
const FIRST_MS = 900
const UPDATE_MS = 400
const easeOut = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t))

/** The rolling digits are generated content. Only roll where that content can be kept from screen readers. */
const canRoll = () =>
  typeof globalThis.CSS?.supports === 'function' && CSS.supports('content', '"1" / ""') && !prefersReducedMotion()

type Props = { value: number; format?: (value: number) => string; className?: string }

/**
 * A number that counts to its value. The text in the document is always the real, final value; only a picture
 * drawn over it (`data-roll`, see .pt-tick) counts. So nothing that reads the page ever gets a number in between.
 */
export function Ticker({ value, format = String, className = '' }: Props) {
  const el = useRef<HTMLSpanElement>(null)
  /** the number on screen right now */
  const seen = useRef(0)
  const counted = useRef(false)
  const write = useRef(format)
  useLayoutEffect(() => { write.current = format })

  useLayoutEffect(() => {
    const node = el.current
    const from = seen.current
    if (!node || from === value) return
    if (!canRoll() || !Number.isFinite(value)) {
      seen.current = value
      counted.current = true
      return
    }
    const whole = Number.isInteger(from) && Number.isInteger(value)
    const length = counted.current ? UPDATE_MS : FIRST_MS
    const start = performance.now()
    let frame = 0
    const draw = (t: number) => {
      const at = from + (value - from) * easeOut(t)
      seen.current = whole ? Math.round(at) : at
      node.dataset.roll = write.current(seen.current)
    }
    const step = (now: number) => {
      const t = (now - start) / length
      if (t < 1) {
        draw(Math.max(0, t))
        frame = requestAnimationFrame(step)
      } else {
        seen.current = value
        counted.current = true
        delete node.dataset.roll
      }
    }
    draw(0)
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      delete node.dataset.roll
    }
  }, [value])

  return <span ref={el} className={`bd-num pt-tick ${className}`}>{format(value)}</span>
}
