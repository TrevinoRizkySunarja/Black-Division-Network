import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError, apiFetch } from '../../lib/api'
import { useAuth } from '../auth'
import { LineChart } from '../charts/LineChart'
import { Icon } from '../icons'
import { Ticker } from '../Ticker'
import { LiveState, Loading, Notice, TabHead, Tag } from '../ui'
import { formatTime, type ClosedPosition, type OpenPosition, type Trading } from '../types'
import { amount, eur, eurSigned, isLocked, patchAgent, pct, pnlTone, slugOf } from './labels'
import { AgentSwitch } from './ui'

const POLL_MS = 30_000
const LOG_PAGE = 20
const SAFE_URL = /^https?:\/\//i

/**
 * The paper trading desk: account, equity curve, positions, trade log, news, Risk meter, switches and reset. A tab in the
 * section of Trading, which always carries the PAPIER banner.
 */
export function TradingPage() {
  const canManage = useAuth().can('manage-agents')
  const [data, setData] = useState<Trading | null>(null)
  const [at, setAt] = useState<Date | null>(null)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<Trading>('/api/trading'))
      setAt(new Date())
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

  const stale = data?.marks_stale ?? false
  const old = stale ? ' (niet actueel)' : ''
  const agentName = (slug: string) => data?.agents.find((a) => slugOf(a.key) === slug)?.name ?? slug

  return (
    <>
      <TabHead title="De desk" sub="Het team oefent op BTC en ETH in euro, met nepgeld en echte koersen, fees en spread. Ververst elke 30 seconden.">
        <LiveState at={at} stale={error} />
      </TabHead>
      {error && <Notice tone="danger">Laden lukte niet.</Notice>}
      {actionError && <Notice tone="danger">{actionError}</Notice>}
      {notice && <Notice key={notice}>{notice}</Notice>}
      {!data && !error && <Loading tall />}

      {data && (
        <>
          {data.account.halted_until && (
            <Notice tone="warn">Risk heeft nieuwe posities gestopt tot {formatTime(data.account.halted_until)}. Stops en exits lopen door.</Notice>
          )}

          {stale && (
            <Notice tone="warn">
              Geen actuele koers{data.marks_at ? ` sinds ${formatTime(data.marks_at)}` : ''}. De bedragen hieronder kunnen een verlies missen.
            </Notice>
          )}

          <div className="pt-cells grid-cols-2 lg:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))]">
            <Tile id="equity" label={`Equity${old}`} value={data.account.equity} format={eur} note={`start ${eur(data.account.starting_equity)}`} wide />
            <Tile id="pnl_today" label={`P&L vandaag${old}`} value={data.account.pnl_today} format={eurSigned} tone={stale ? '' : pnlTone(data.account.pnl_today)} />
            <Tile id="pnl_total" label={`P&L sinds reset${old}`} value={data.account.pnl_total} format={eurSigned} tone={stale ? '' : pnlTone(data.account.pnl_total)} />
            <Tile id="cash" label="Cash" value={data.account.cash} format={eur} className="col-span-2 lg:col-span-1" />
          </div>

          <div className="p-card pt-key">
            <h3 className="p-label mb-4">Equity, 7 dagen</h3>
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

          <div>
            <h3 className="p-label mb-3">Open posities</h3>
            {data.positions_open.length === 0 ? (
              <p className="pt-rows pt-empty">Geen open posities.</p>
            ) : (
              <OpenTable positions={data.positions_open} agentName={agentName} stale={stale} />
            )}
          </div>

          <div>
            <h3 className="p-label mb-3">Tradelog</h3>
            <TradeLog positions={data.positions_closed} agentName={agentName} />
          </div>

          <section aria-labelledby="lab-title" className="p-card relative flex items-center justify-between gap-x-6 transition-colors hover:bg-raised">
            <div className="min-w-0">
              <h3 id="lab-title" className="text-lg font-semibold"><Link to="/portal/company/trading/lab" className="pt-stretch">Strategielab</Link></h3>
              <p className="mt-1 text-sm text-pretty text-soft">Welke regels zouden op oude koersen hebben gewerkt, en hoe zeker is dat? Met de trades op de candles.</p>
            </div>
            <Icon name="next" />
          </section>

          <section aria-label="Agents">
            <h3 className="p-label mb-3">Agents</h3>
            <ul className="pt-cells sm:grid-cols-2">
              {data.agents.map((a) => (
                <li key={a.key} className="flex min-h-18 items-center justify-between gap-4 py-2!">
                  <Link to={`/portal/agents/${a.key}`} className="inline-flex min-h-(--pt-tap) min-w-11 items-center font-semibold underline-offset-4 hover:underline">{a.name}</Link>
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
    </>
  )
}

type TileProps = { id: string; label: string; value: string; format: (v: number) => string; note?: string; tone?: string; wide?: boolean; className?: string }

function Tile({ id, label, value, format, note, tone = '', wide = false, className = '' }: TileProps) {
  return (
    <div data-testid={`tile-${id}`} className={`${wide ? 'col-span-2 lg:col-span-1' : ''} ${className}`}>
      <p className="pt-cap">{label}</p>
      <p className="mt-2"><Ticker value={Number(value)} format={format} className={`pt-num ${wide ? 'pt-num-xl' : 'max-sm:text-xl!'} ${tone}`} /></p>
      {note && <p className="bd-num mt-1 text-[0.8125rem] text-muted">{note}</p>}
    </div>
  )
}

function Meter({ label, testId, used, limit }: { label: string; testId: string; used: number; limit: number }) {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const text = `${pct(used)} van ${pct(limit)}`
  const color = ratio >= 1 ? 'bg-danger' : ratio >= 0.66 ? 'bg-warn' : 'bg-soft'
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2 text-[0.9375rem]">
        <span>{label}</span>
        <span data-testid={testId} className="bd-num text-sm text-soft">{text}</span>
      </div>
      <div
        role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-valuetext={text}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div className={`h-full origin-left rounded-full transition-transform duration-[var(--bd-dur-ticker-update)] ease-bd-out ${color}`} style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </div>
  )
}

function RiskCard({ risk }: { risk: Trading['risk'] }) {
  return (
    <section aria-label="Risk" className="p-card grid content-start gap-5">
      <h3 className="p-label">Risk</h3>
      {risk === null ? (
        <p className="text-sm text-muted">Nog geen risicodata: de engine heeft nog geen snapshot gestuurd.</p>
      ) : (
        <>
          <Meter label="Dagverlies" testId="risk-loss" used={Math.max(0, risk.daily_loss_used)} limit={risk.daily_loss_limit} />
          <Meter label="Blootstelling" testId="risk-exposure" used={risk.exposure} limit={risk.exposure_cap} />
          <p className="text-[0.8125rem] text-muted">Bij {pct(risk.daily_loss_limit)} dagverlies stopt Risk nieuwe posities tot morgen.</p>
        </>
      )}
    </section>
  )
}

function NewsCard({ news }: { news: Trading['news'] }) {
  return (
    <section aria-label="Nieuws" className="p-card grid content-start gap-4">
      <h3 className="p-label">Nieuws</h3>
      {news === null ? (
        <p className="text-sm text-muted">Nog geen nieuwsstatus: de engine heeft nog geen snapshot gestuurd.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Tag tone={news.state === 'loud' ? 'warn' : 'ok'}>{news.state === 'loud' ? 'luid' : 'rustig'}</Tag>
            {news.since && <span className="text-[0.8125rem] text-muted">sinds {formatTime(news.since)}</span>}
          </p>
          {news.state === 'loud' && <p className="text-sm text-soft">Geen nieuwe posities zolang het nieuws luid is. Stops en exits lopen door.</p>}
          {news.headlines.length === 0 ? (
            <p className="text-sm text-muted">Geen koppen.</p>
          ) : (
            <ul className="border-t border-line text-sm">
              {news.headlines.map((h, i) => (
                <li key={`${h.at}-${i}`} className="relative flex flex-col border-b border-line py-3 last:border-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  {SAFE_URL.test(h.url) ? (
                    <a href={h.url} target="_blank" rel="noopener noreferrer" className="pt-stretch min-w-0 break-words underline-offset-4 hover:underline">{h.title}</a>
                  ) : (
                    <span className="min-w-0 break-words">{h.title}</span>
                  )}
                  <time dateTime={h.at} className="pt-meta shrink-0">{formatTime(h.at)}</time>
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

/** Below 1280 px every row becomes a block with its own labels, so nothing has to scroll sideways. */
const OPEN = ['Paar', 'Kant', 'Agent', 'Grootte', 'Instap', 'Stop', 'Koers', 'Ongerealiseerd', 'Reden']
const LOG = ['Gesloten', 'Paar', 'Kant', 'Agent', 'Instap', 'Uitstap', 'P&L na fees', 'Waarom']
const RIGHT = new Set(['Grootte', 'Instap', 'Stop', 'Koers', 'Uitstap', 'Ongerealiseerd', 'P&L na fees'])

function Positions({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return (
    <div className="pt-rows">
      <table role="table" aria-label={label} className="pt-table pt-wide">
        <thead role="rowgroup"><tr role="row">{columns.map((c) => <th key={c} role="columnheader" className={RIGHT.has(c) ? 'right' : ''}>{c}</th>)}</tr></thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  )
}

function Cell({ label, tone = '', plain = false, wide = false, children }: { label: string; tone?: string; plain?: boolean; wide?: boolean; children: ReactNode }) {
  return <td role="cell" data-label={label} className={`${plain ? '' : 'num'} ${RIGHT.has(label) ? 'right' : ''} ${wide ? 'wide' : ''} ${tone}`}>{children}</td>
}

function OpenTable({ positions, agentName, stale }: { positions: OpenPosition[]; agentName: (slug: string) => string; stale: boolean }) {
  return (
    <Positions label="Open posities" columns={OPEN}>
      {positions.map((p) => (
        <tr key={p.id} role="row">
          <Cell label="Paar" tone="text-text">{p.pair}</Cell>
          <Cell label="Kant" plain>{sideLabel(p.side)}</Cell>
          <Cell label="Agent" plain>{agentName(p.agent)}</Cell>
          <Cell label="Grootte">{amount(p.size)}</Cell>
          <Cell label="Instap">{eur(p.entry_price)}</Cell>
          <Cell label="Stop">{eur(p.stop_price)}</Cell>
          <Cell label="Koers">{stale ? '–' : eur(p.mark_price)}</Cell>
          <Cell label="Nu, vóór sluitkosten" tone={stale ? 'text-muted' : pnlTone(p.unrealised_pnl)}>{stale ? 'niet actueel' : eurSigned(p.unrealised_pnl)}</Cell>
          <Cell label="Reden" plain wide tone="text-soft">{p.open_reason}</Cell>
        </tr>
      ))}
    </Positions>
  )
}

function TradeLog({ positions, agentName }: { positions: ClosedPosition[]; agentName: (slug: string) => string }) {
  const [shown, setShown] = useState(LOG_PAGE)
  if (positions.length === 0) return <p className="pt-rows pt-empty">Nog geen gesloten trades sinds de laatste reset.</p>
  return (
    <>
      <Positions label="Tradelog" columns={LOG}>
        {positions.slice(0, shown).map((p) => (
          <tr key={p.id} role="row">
            <Cell label="Gesloten" tone="text-muted">{formatTime(p.closed_at)}</Cell>
            <Cell label="Paar">{p.pair}</Cell>
            <Cell label="Kant" plain>{sideLabel(p.side)}</Cell>
            <Cell label="Agent" plain>{agentName(p.agent)}</Cell>
            <Cell label="Instap">{eur(p.entry_price)}</Cell>
            <Cell label="Uitstap">{eur(p.exit_price)}</Cell>
            <Cell label="P&L na fees" tone={pnlTone(p.pnl)}>{eurSigned(p.pnl)}</Cell>
            <Cell label="Waarom" plain wide>
              <p>{p.close_reason}</p>
              <p className="text-muted">Open: {p.open_reason}</p>
            </Cell>
          </tr>
        ))}
      </Positions>
      {positions.length > shown && (
        <button type="button" className="p-button-ghost mt-3" onClick={() => setShown((n) => n + LOG_PAGE)}>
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
    <div>
      <h3 className="p-label mb-3">Rekening</h3>
      {!asking ? (
        <button type="button" className="p-button-danger" onClick={() => setAsking(true)}>Papierrekening resetten</button>
      ) : (
        <div role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-desc" className="bd-page-in grid gap-3 rounded-card border border-danger bg-panel p-4">
          <h4 id="reset-title" className="text-lg font-semibold">Papierrekening resetten?</h4>
          <p id="reset-desc" className="max-w-2xl text-[0.9375rem] text-pretty text-soft">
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
