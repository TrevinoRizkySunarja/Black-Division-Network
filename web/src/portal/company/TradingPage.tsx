import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { LineChart } from '../charts/LineChart'
import { formatTime, type ClosedPosition, type OpenPosition, type Trading } from '../types'
import { amount, eur, eurSigned, isLocked, patchAgent, pct, pnlTone, slugOf } from './labels'
import { AgentSwitch, PaperBanner } from './ui'

const POLL_MS = 30_000
const LOG_PAGE = 20
const SAFE_URL = /^https?:\/\//i

/** The paper trading desk: account, equity curve, positions, trade log, news, Risk meter, switches and reset. */
export function TradingPage() {
  const canManage = useAuth().can('manage-agents')
  const [data, setData] = useState<Trading | null>(null)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<Trading>('/api/trading'))
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    let inFlight = false
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return
      inFlight = true
      try {
        await load()
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const timer = setInterval(() => void refresh(), POLL_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load])

  async function toggle(key: string, enabled: boolean) {
    setBusy(key)
    setActionError(null)
    const message = await patchAgent(key, { enabled })
    if (message) setActionError(message)
    else setData((d) => d && { ...d, agents: d.agents.map((a) => (a.key === key ? { ...a, enabled } : a)) })
    setBusy(null)
  }

  async function reset() {
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch('/api/trading/reset', { method: 'POST' })
      setNotice(`Papierrekening is gereset naar ${eur(data?.account.starting_equity ?? 10000)}.`)
      await load()
      return true
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0
      setActionError(
        status === 429 ? 'Te vaak gereset: dat kan 3 keer per uur. Probeer het later opnieuw.'
          : status === 403 ? 'Geen toegang: je rol mag de papierrekening niet resetten.'
            : 'Resetten lukte niet. Probeer het opnieuw.',
      )
      return false
    }
  }

  const agentName = (slug: string) => data?.agents.find((a) => slugOf(a.key) === slug)?.name ?? slug

  return (
    <section className="space-y-6">
      <PaperBanner />
      <header>
        <p className="p-label">Papieren handelsdesk</p>
        <h1 className="mt-1 text-3xl font-bold">Trading</h1>
        <p className="mt-1 text-sm text-muted">Zes agents oefenen op BTC en ETH in euro, met nepgeld en echte koersen, fees en spread. Ververst elke 30 seconden.</p>
      </header>
      {error && <p role="alert" className="text-danger">Laden lukte niet.</p>}
      {actionError && <p role="alert" className="rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">{actionError}</p>}
      {notice && <p role="status" className="rounded-md border border-line bg-raised px-3 py-2 text-sm">{notice}</p>}
      {!data && !error && <p className="text-muted">Laden…</p>}

      {data && (
        <>
          {data.account.halted_until && (
            <p role="status" className="rounded-md border border-warn/50 bg-warn/10 px-3 py-2 text-sm text-warn">
              Risk heeft nieuwe posities gestopt tot {formatTime(data.account.halted_until)}. Stops en exits lopen door.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile id="equity" label="Equity" value={eur(data.account.equity)} note={`start ${eur(data.account.starting_equity)}`} />
            <Tile id="cash" label="Cash" value={eur(data.account.cash)} />
            <Tile id="pnl_today" label="P&L vandaag" value={eurSigned(data.account.pnl_today)} tone={pnlTone(data.account.pnl_today)} />
            <Tile id="pnl_total" label="P&L sinds reset" value={eurSigned(data.account.pnl_total)} tone={pnlTone(data.account.pnl_total)} />
          </div>

          <div className="p-card">
            <h2 className="p-label mb-3">Equity, 7 dagen</h2>
            <LineChart
              label="Equity-curve"
              points={data.equity_curve.map((p) => ({ at: p.at, value: Number(p.equity) }))}
              format={eur}
              baseline={Number(data.account.starting_equity)}
              empty="Nog geen equity-punten. De engine schrijft er elke 5 minuten één."
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <RiskCard risk={data.risk} />
            <NewsCard news={data.news} />
          </div>

          <div className="p-card space-y-3">
            <h2 className="p-label">Open posities</h2>
            {data.positions_open.length === 0 ? (
              <p className="text-sm text-muted">Geen open posities.</p>
            ) : (
              <OpenTable positions={data.positions_open} agentName={agentName} />
            )}
          </div>

          <div className="p-card space-y-3">
            <h2 className="p-label">Tradelog</h2>
            <TradeLog positions={data.positions_closed} agentName={agentName} />
          </div>

          <section aria-label="Agents" className="p-card space-y-3">
            <h2 className="p-label">Agents</h2>
            <ul className="divide-y divide-line">
              {data.agents.map((a) => (
                <li key={a.key} className="flex items-center justify-between gap-4 py-2.5">
                  <Link to={`/portal/agents/${a.key}`} className="font-medium hover:text-signal">{a.name}</Link>
                  <AgentSwitch
                    agentKey={a.key} name={a.name} enabled={a.enabled} locked={isLocked(a.key, a.locked)} lockReason={a.locked_reason} canManage={canManage}
                    busy={busy === a.key} onToggle={(next) => void toggle(a.key, next)}
                  />
                </li>
              ))}
            </ul>
          </section>

          {canManage && <ResetControl startingEquity={data.account.starting_equity} onConfirm={reset} />}
        </>
      )}
    </section>
  )
}

function Tile({ id, label, value, note, tone = '' }: { id: string; label: string; value: string; note?: string; tone?: string }) {
  return (
    <div data-testid={`tile-${id}`} className="p-card !p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-semibold ${tone}`}>{value}</p>
      {note && <p className="mt-1 font-mono text-xs text-muted">{note}</p>}
    </div>
  )
}

function Meter({ label, testId, used, limit }: { label: string; testId: string; used: number; limit: number }) {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const text = `${pct(used)} van ${pct(limit)}`
  const color = ratio >= 1 ? 'bg-danger' : ratio >= 0.66 ? 'bg-warn' : 'bg-signal'
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span data-testid={testId} className="font-mono text-xs text-muted">{text}</span>
      </div>
      <div
        role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-valuetext={text}
        className="h-2 overflow-hidden rounded-full bg-raised"
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  )
}

function RiskCard({ risk }: { risk: Trading['risk'] }) {
  return (
    <section aria-label="Risk" className="p-card space-y-4">
      <h2 className="p-label">Risk</h2>
      {risk === null ? (
        <p className="text-sm text-muted">Nog geen risicodata: de engine heeft nog geen snapshot gestuurd.</p>
      ) : (
        <>
          <Meter label="Dagverlies" testId="risk-loss" used={Math.max(0, risk.daily_loss_used)} limit={risk.daily_loss_limit} />
          <Meter label="Blootstelling" testId="risk-exposure" used={risk.exposure} limit={risk.exposure_cap} />
          <p className="text-xs text-muted">Bij {pct(risk.daily_loss_limit)} dagverlies stopt Risk nieuwe posities tot morgen.</p>
        </>
      )}
    </section>
  )
}

function NewsCard({ news }: { news: Trading['news'] }) {
  return (
    <section aria-label="Nieuws" className="p-card space-y-3">
      <h2 className="p-label">Nieuws</h2>
      {news === null ? (
        <p className="text-sm text-muted">Nog geen nieuwsstatus: de engine heeft nog geen snapshot gestuurd.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded-full border px-2 py-0.5 font-mono text-xs ${news.state === 'loud' ? 'border-warn/60 text-warn' : 'border-ok/50 text-ok'}`}>
              {news.state === 'loud' ? 'luid' : 'rustig'}
            </span>
            {news.since && <span className="font-mono text-xs text-muted">sinds {formatTime(news.since)}</span>}
          </p>
          {news.state === 'loud' && <p className="text-xs text-muted">Geen nieuwe posities zolang het nieuws luid is. Stops en exits lopen door.</p>}
          {news.headlines.length === 0 ? (
            <p className="text-sm text-muted">Geen koppen.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {news.headlines.map((h, i) => (
                <li key={`${h.at}-${i}`} className="flex items-baseline justify-between gap-3">
                  {SAFE_URL.test(h.url) ? (
                    <a href={h.url} target="_blank" rel="noopener noreferrer" className="hover:text-signal hover:underline">{h.title}</a>
                  ) : (
                    <span>{h.title}</span>
                  )}
                  <span className="shrink-0 font-mono text-[11px] text-muted">{formatTime(h.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

const sideLabel = (side: 'long' | 'short') => (side === 'short' ? 'short (gesimuleerd)' : 'long')
const th = 'p-2 font-normal whitespace-nowrap'
const td = 'p-2 align-top whitespace-nowrap'

function OpenTable({ positions, agentName }: { positions: OpenPosition[]; agentName: (slug: string) => string }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Open posities" className="w-full text-left text-sm">
        <thead className="text-xs text-muted">
          <tr><th className={th}>Paar</th><th className={th}>Kant</th><th className={th}>Agent</th><th className={th}>Grootte</th><th className={th}>Instap</th><th className={th}>Stop</th><th className={th}>Koers</th><th className={th}>Ongerealiseerd</th><th className={th}>Reden</th></tr>
        </thead>
        <tbody className="font-mono text-xs">
          {positions.map((p) => (
            <tr key={p.id} className="border-t border-line">
              <td className={td}>{p.pair}</td>
              <td className={td}>{sideLabel(p.side)}</td>
              <td className={`${td} font-sans`}>{agentName(p.agent)}</td>
              <td className={td}>{amount(p.size)}</td>
              <td className={td}>{eur(p.entry_price)}</td>
              <td className={td}>{eur(p.stop_price)}</td>
              <td className={td}>{eur(p.mark_price)}</td>
              <td className={`${td} ${pnlTone(p.unrealised_pnl)}`}>{eurSigned(p.unrealised_pnl)}</td>
              <td className="min-w-56 p-2 align-top font-sans text-muted">{p.open_reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TradeLog({ positions, agentName }: { positions: ClosedPosition[]; agentName: (slug: string) => string }) {
  const [shown, setShown] = useState(LOG_PAGE)
  if (positions.length === 0) return <p className="text-sm text-muted">Nog geen gesloten trades sinds de laatste reset.</p>
  return (
    <>
      <div className="overflow-x-auto">
        <table aria-label="Tradelog" className="w-full text-left text-sm">
          <thead className="text-xs text-muted">
            <tr><th className={th}>Gesloten</th><th className={th}>Paar</th><th className={th}>Kant</th><th className={th}>Agent</th><th className={th}>Instap</th><th className={th}>Uitstap</th><th className={th}>P&L na fees</th><th className={th}>Waarom</th></tr>
          </thead>
          <tbody className="font-mono text-xs">
            {positions.slice(0, shown).map((p) => (
              <tr key={p.id} className="border-t border-line">
                <td className={`${td} text-muted`}>{formatTime(p.closed_at)}</td>
                <td className={td}>{p.pair}</td>
                <td className={td}>{sideLabel(p.side)}</td>
                <td className={`${td} font-sans`}>{agentName(p.agent)}</td>
                <td className={td}>{eur(p.entry_price)}</td>
                <td className={td}>{eur(p.exit_price)}</td>
                <td className={`${td} ${pnlTone(p.pnl)}`}>{eurSigned(p.pnl)}</td>
                <td className="min-w-64 p-2 align-top font-sans">
                  <p>{p.close_reason}</p>
                  <p className="text-muted">Open: {p.open_reason}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {positions.length > shown && (
        <button type="button" className="p-button-ghost h-8 text-xs" onClick={() => setShown((n) => n + LOG_PAGE)}>
          Meer tonen ({positions.length - shown})
        </button>
      )}
    </>
  )
}

function ResetControl({ startingEquity, onConfirm }: { startingEquity: string; onConfirm: () => Promise<boolean> }) {
  const [asking, setAsking] = useState(false)
  const [working, setWorking] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (asking) cancelRef.current?.focus()
  }, [asking])

  async function confirm() {
    setWorking(true)
    const ok = await onConfirm()
    setWorking(false)
    if (ok) setAsking(false)
  }

  return (
    <div className="p-card space-y-3">
      <h2 className="p-label">Rekening</h2>
      {!asking ? (
        <button type="button" className="p-button-danger" onClick={() => setAsking(true)}>Papierrekening resetten</button>
      ) : (
        <div role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-desc" className="space-y-3 rounded-md border border-danger/60 p-4">
          <h3 id="reset-title" className="font-semibold">Papierrekening resetten?</h3>
          <p id="reset-desc" className="text-sm text-muted">
            Alle open posities sluiten tegen de laatste koers en de rekening gaat terug naar {eur(startingEquity)}. Oude trades blijven bewaard; het totaal, de tradelog en de equity-curve tellen daarna vanaf nu.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="p-button-danger" disabled={working} onClick={() => void confirm()}>Ja, resetten</button>
            <button ref={cancelRef} type="button" className="p-button-ghost" disabled={working} onClick={() => setAsking(false)}>Annuleer</button>
          </div>
        </div>
      )}
    </div>
  )
}
