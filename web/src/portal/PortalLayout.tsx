import { NavLink, Outlet } from 'react-router'
import { ThemeToggle } from '../theme/ThemeToggle'
import { useAuth } from './auth'
import { ROLE_LABEL } from './UsersPage'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'
const staticDemo = import.meta.env.VITE_STATIC_DEMO === '1'
const links = [
  ['/portal/hub', 'Hub'],
  ['/portal/company', 'Bedrijf'],
  ['/portal/trading', 'Trading'],
  ['/portal', 'Inbox'],
  ['/portal/conversations', 'Gesprekken'],
  ['/portal/forms', 'Formulieren'],
  ['/portal/documents', 'Voorstellen'],
  ['/portal/knowledge', 'Kennisbank'],
  ['/portal/reports', 'Rapporten'],
  ['/portal/activity', 'Activiteit'],
] as const

export function PortalLayout() {
  const { user, logout, can } = useAuth()
  const visible = [
    ...links,
    ...(can('export-data') ? [['/portal/exports', 'Exporteren'] as const] : []),
    ...(can('manage-users') ? [['/portal/team', 'Team'] as const] : []),
  ]
  return (
    <div className="bd-night min-h-screen text-text md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b border-line bg-panel p-4 md:min-h-screen md:border-r md:border-b-0">
        <p className="font-display text-lg font-bold">{brand}</p>
        <p className="p-label mt-1">Night operations</p>
        <nav className="mt-6 flex gap-1 overflow-x-auto md:flex-col">
          {visible.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/portal'} className={({ isActive }) => `rounded-md px-3 py-2 text-sm whitespace-nowrap ${isActive ? 'bg-raised text-signal' : 'text-muted hover:text-text'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-6 hidden border-t border-line pt-4 text-xs text-muted md:block">
          <p>{user?.name}</p>
          {user && <p className="mt-1 font-mono text-[11px] tracking-widest text-signal uppercase">{ROLE_LABEL[user.role]}</p>}
          <button type="button" onClick={logout} className="mt-2 hover:text-text">Uitloggen</button>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-5xl p-6 pb-24 md:p-10">
        {staticDemo && <p role="note" className="mb-6 rounded-md border border-line bg-raised px-3 py-2 text-sm">Testversie met voorbeeldgegevens. Er wordt niets verstuurd of opgeslagen.</p>}
        <Outlet />
      </main>
      <ThemeToggle className="fixed right-4 bottom-4 z-50" />
    </div>
  )
}
