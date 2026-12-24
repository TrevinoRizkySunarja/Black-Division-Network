/** The emblem in the colours of the theme. Drawn inline, so it needs no request and works under any base path. */
export function Emblem({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" className={className} fill="none" strokeLinejoin="miter">
      <path d="M100 14 176 50l-8 84-68 52-68-52-8-84Z" fill="var(--bd-panel)" stroke="var(--bd-text)" strokeWidth="9" />
      <path d="M100 116v44" stroke="var(--bd-line-control)" strokeWidth="6" />
      <path d="m50 84 43 13-2 13-35-9ZM150 84l-43 13 2 13 35-9Z" fill="var(--bd-signal)" />
    </svg>
  )
}
