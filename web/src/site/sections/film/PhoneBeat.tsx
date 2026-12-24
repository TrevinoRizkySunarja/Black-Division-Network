import { useLayoutEffect, useRef } from 'react'
import { APPROVE_AT, type FilmFeed } from '../../../three/film/timeline'

/**
 * A phone with one example approval, laid out like the action card in the app. It is a picture of the app: the
 * buttons are drawn, not real controls. All sizes are in em, so the caller's font size scales the whole phone.
 * With `feed` it slides in and gets approved along with the film; without, it stands still.
 */
export function PhoneBeat({ feed, approved = false }: { feed?: FilmFeed; approved?: boolean }) {
  const phone = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => feed?.((film, progress) => {
    const el = phone.current
    if (!el) return
    const away = 1 - film.phone
    el.style.visibility = film.phone > 0 ? 'visible' : 'hidden'
    el.style.transform = `translate3d(${(away * 130).toFixed(2)}%, 0, 0) rotate(${(away * 5).toFixed(2)}deg)`
    el.dataset.approved = String(progress >= APPROVE_AT)
  }), [feed])

  return (
    <div
      ref={phone}
      data-approved={approved}
      className="group w-[18.5em] rounded-[2.6em] border border-line-strong bg-[#050505] p-[0.55em] text-text shadow-elev-3"
      style={feed && { visibility: 'hidden' }}
    >
      <div className="flex min-h-[33em] flex-col rounded-[2.1em] bg-ink px-[1.15em] pt-[0.9em] pb-[1.1em]">
        <div className="flex items-center justify-between font-mono text-[0.75em] text-muted">
          <span className="text-soft">22:48</span>
          <span className="rounded-sm border border-line-strong px-[0.5em] py-[0.1em]">Voorbeeld</span>
        </div>

        <p className="bd-heading mt-[1.1em] text-[1.4em]">Wacht op jou</p>

        <div className="mt-[0.9em] rounded-card border border-line bg-panel p-[1em]">
          <p className="font-mono text-[0.7em] tracking-[0.08em] text-muted uppercase">Antwoord op contactformulier</p>
          <p className="mt-[0.5em] font-semibold leading-snug">Kan ik zaterdag langskomen?</p>
          <p className="mt-[0.15em] text-[0.8em] text-muted">Aan: klant@example.com</p>
          <p className="mt-[0.9em] border-l-2 border-line-strong pl-[0.8em] text-[0.875em] leading-normal text-soft">
            Goedendag, zaterdag zijn we open. U kunt binnenlopen, een afspraak is niet nodig.
          </p>
          <p className="mt-[0.9em] text-[0.8em] text-muted">Voorgesteld door Commander</p>
        </div>

        <div className="mt-auto pt-[1.2em]">
          {/* both states share one cell, so approving moves nothing */}
          <div className="grid *:[grid-area:1/1]">
            <div className="grid gap-[0.6em] transition-opacity duration-(--bd-dur-state) group-data-[approved=true]:opacity-0">
              <span className="rounded-control bg-signal py-[0.75em] text-center font-semibold text-on-signal">Goedkeuren</span>
              <span className="rounded-control border border-line-control py-[0.7em] text-center text-[0.95em] text-soft">Afwijzen</span>
            </div>
            <div className="grid content-start gap-[0.7em] opacity-0 transition-opacity duration-(--bd-dur-state) group-data-[approved=true]:opacity-100">
              <span className="flex items-center justify-center gap-[0.5em] rounded-control border border-signal-line bg-signal-dim py-[0.75em] font-semibold text-signal">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-[1em]" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 8.5 3.2 3.2L13 4.8" /></svg>
                Goedgekeurd
              </span>
              <span className="text-center text-[0.875em] text-soft">De e-mail is onderweg naar de klant.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
