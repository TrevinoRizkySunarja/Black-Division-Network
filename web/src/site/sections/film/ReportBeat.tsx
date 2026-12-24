import { useLayoutEffect, useRef } from 'react'
import type { FilmFeed } from '../../../three/film/timeline'

const SECTIONS: [string, string][] = [
  ['Klant', 'Vragen over openingstijden en bezorging beantwoord uit de kennisbank.'],
  ['Overgedragen', 'Een klacht staat klaar voor een medewerker.'],
  ['Wacht op jou', 'Een concept-antwoord en een voorstel voor de FAQ.'],
  ['Trading (papier)', 'Geen transacties. Papier, geen echt geld, geen advies.'],
]

/**
 * The 07:00 report as a sheet of paper in the daylight palette. An example without figures, and it says so.
 * Sizes are in em, like the phone.
 */
export function ReportBeat({ feed }: { feed?: FilmFeed }) {
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => feed?.(({ report }) => {
    const el = sheet.current
    if (!el) return
    el.style.visibility = report > 0 ? 'visible' : 'hidden'
    // paper is opaque: it fades in quickly and then slides the rest of the way
    el.style.opacity = Math.min(1, report * 5).toFixed(3)
    el.style.transform = `translate3d(0, ${((1 - report) * 3).toFixed(3)}em, 0)`
  }), [feed])

  return (
    <div
      ref={sheet}
      data-theme="light"
      className="w-[25em] max-w-full rounded-sm bg-panel px-[1.75em] pt-[1.5em] pb-[1.4em] text-text shadow-[0_24px_60px_-20px_rgb(6_6_5/0.6)]"
      style={feed && { visibility: 'hidden' }}
    >
      <div className="flex items-baseline justify-between font-mono text-[0.75em] text-muted">
        <span>Black Division</span>
        <span className="rounded-sm border border-line-strong px-[0.5em] py-[0.1em]">Voorbeeld</span>
      </div>
      <div className="mt-[1.1em] flex items-baseline justify-between gap-[1em] border-b-2 border-text pb-[0.6em]">
        <p className="bd-heading text-[1.75em]">Ochtendrapport</p>
        <p className="bd-num text-[1.35em]">07:00</p>
      </div>
      <dl>
        {SECTIONS.map(([name, text]) => (
          <div key={name} className="grid grid-cols-[7.6em_1fr] gap-[1em] border-b border-line py-[0.8em] text-[0.875em] leading-normal">
            <dt className="font-semibold">{name}</dt>
            <dd className="text-soft">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-[1em] text-[0.8em] leading-normal text-muted">In jouw rapport staat wat er die nacht bij jou binnenkwam.</p>
    </div>
  )
}
