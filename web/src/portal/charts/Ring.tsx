type Props = { label: string; value: number | null; color?: string }

const R = 42
const C = 2 * Math.PI * R

/** Progress ring for a 0..1 rate. `null` renders a dash and "geen data". */
export function Ring({ label, value, color = 'var(--bd-soft)' }: Props) {
  const pct = value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100)
  const summary = pct === null ? `${label}: geen data` : `${label}: ${pct}%`
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={summary} className="mx-auto size-24 sm:size-28">
      <circle cx="50" cy="50" r={R} fill="none" stroke="var(--bd-line)" strokeWidth="4" />
      {pct !== null && pct > 0 && (
        <circle
          cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="4" className="pt-ring"
          strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 50 50)"
        />
      )}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" fill="var(--bd-text)" className="font-mono" fontSize="21" fontWeight="500">
        {pct === null ? '—' : `${pct}%`}
      </text>
    </svg>
  )
}
