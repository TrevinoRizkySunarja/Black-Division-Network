import { useEffect, useState } from 'react'
import { DEPARTMENT_NAME } from '../company/labels'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'
/** A page inside a tab that has its own address also has its own name in the browser. */
export function useTitle(title: string | undefined) {
  useEffect(() => { if (title) document.title = `${title}, ${DEPARTMENT_NAME.trading} · ${brand}` }, [title])
}

/** Shows a list a part at a time. */
export function useMore<T>(items: T[], page: number) {
  const [shown, setShown] = useState(page)
  const left = items.length - shown
  return [items.slice(0, shown), left > 0 && <p><button type="button" className="p-button-ghost" onClick={() => setShown((n) => n + page)}>Meer tonen ({left})</button></p>] as const
}
