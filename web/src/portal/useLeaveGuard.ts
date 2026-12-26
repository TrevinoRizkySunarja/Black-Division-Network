import { useCallback, useEffect, useRef } from 'react'

const QUESTION = 'Je hebt iets geschreven dat nog niet is bewaard. Toch weggaan?'
/** What to say when unsaved text is put back in its field. */
export const PUT_BACK = 'Dit had je nog niet bewaard. Het staat er weer.'
/** Before typed text makes room for something else. */
export const throwAway = () => window.confirm('Je hebt iets geschreven dat nog niet is bewaard. Weggooien?')

/** What was typed and not saved, per place, for as long as this tab lives. The back button cannot be stopped, so nothing gets lost. */
const kept = new Map<string, unknown>()
/** Clicks that were already answered: with two forms open there is one question, not two. */
const answered = new WeakSet<Event>()

/**
 * Warns before unsaved work is left behind: on closing the tab, and on every link to another page. `place` is the key it
 * is kept under and must hold the person too, because someone else can log in on the same tab. Gives back a way to
 * forget the text: call it when it is saved or thrown away.
 */
export function useLeaveGuard(place: string, unsaved: unknown) {
  const latest = useRef(unsaved)
  useEffect(() => { latest.current = unsaved })
  const dirty = unsaved !== null

  useEffect(() => {
    if (!dirty) return
    const close = (e: BeforeUnloadEvent) => e.preventDefault()
    // Before the router sees the click, so a "no" really stays here.
    const follow = (e: MouseEvent) => {
      if (answered.has(e) || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element | null)?.closest?.('a[href]')
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')) return
      if (link.origin === window.location.origin && link.pathname === window.location.pathname) return
      answered.add(e)
      if (window.confirm(QUESTION)) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('beforeunload', close)
    document.addEventListener('click', follow, true)
    return () => {
      window.removeEventListener('beforeunload', close)
      document.removeEventListener('click', follow, true)
    }
  }, [dirty])

  useEffect(() => () => {
    if (latest.current === null) kept.delete(place)
    else kept.set(place, latest.current)
  }, [place])

  return useCallback(() => { latest.current = null; kept.delete(place) }, [place])
}

/** What was still here from last time. Reading it does not take it away: the guard does that when it is saved. */
export const keptWork = <T,>(place: string) => (kept.get(place) as T | undefined) ?? null
/** Only for tests. */
export const forgetKeptWork = () => kept.clear()
