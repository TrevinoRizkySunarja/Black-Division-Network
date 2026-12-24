import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ProposalPage } from './client/ProposalPage'
import { DocumentsPage } from './portal/documents/DocumentsPage'
import { HomePage } from './site/HomePage'
import { ActivityPage } from './portal/ActivityPage'
import { AgentPage } from './portal/company/AgentPage'
import { CompanyPage } from './portal/company/CompanyPage'
import { DepartmentPage } from './portal/company/DepartmentPage'
import { TradingPage } from './portal/company/TradingPage'
import { AuthProvider, RequireAuth } from './portal/auth'
import { ConversationDetailPage, ConversationsPage } from './portal/ConversationsPage'
import { ExportsPage } from './portal/ExportsPage'
import { HubPage } from './portal/HubPage'
import { InboxPage } from './portal/InboxPage'
import { KnowledgePage } from './portal/KnowledgePage'
import { LoginPage } from './portal/LoginPage'
import { PortalLayout } from './portal/PortalLayout'
import { ReportsPage } from './portal/ReportsPage'
import { FormsPage } from './portal/FormsPage'
import { UsersPage } from './portal/UsersPage'
import { applyMotion } from './three/motion'
import { applyStoredTheme } from './theme/ThemeToggle'
import './index.css'

applyStoredTheme()
applyMotion()

// Dev only: the 3D scene with a slider for every state. Left out of production builds.
const HQLab = import.meta.env.DEV
  ? lazy(() => import('./three/lab/HQLab').then((m) => ({ default: m.HQLab })))
  : null
const ZoomLab = import.meta.env.DEV
  ? lazy(() => import('./three/zoom/lab/ZoomLab').then((m) => ({ default: m.ZoomLab })))
  : null

const FilmLab = import.meta.env.DEV
  ? lazy(() => import('./site/sections/ScrollFilm').then((m) => ({ default: m.ScrollFilm })))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/d" element={<ProposalPage />} />
        <Route path="/demo" element={<Navigate to="/" replace />} />
        <Route
          path="/portal/*"
          element={
            <AuthProvider>
              <Routes>
                <Route path="login" element={<LoginPage />} />
                <Route element={<RequireAuth><PortalLayout /></RequireAuth>}>
                  <Route index element={<InboxPage />} />
                  <Route path="hub" element={<HubPage />} />
                  <Route path="company" element={<CompanyPage />} />
                  <Route path="company/:key" element={<DepartmentPage />} />
                  <Route path="agents/:key" element={<AgentPage />} />
                  <Route path="trading" element={<TradingPage />} />
                  <Route path="conversations" element={<ConversationsPage />} />
                  <Route path="conversations/:id" element={<ConversationDetailPage />} />
                  <Route path="forms" element={<FormsPage />} />
                  <Route path="submissions" element={<Navigate to="/portal/forms" replace />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="knowledge" element={<KnowledgePage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="activity" element={<ActivityPage />} />
                  <Route path="exports" element={<ExportsPage />} />
                  <Route path="team" element={<UsersPage />} />
                </Route>
              </Routes>
            </AuthProvider>
          }
        />
        {HQLab && <Route path="/lab/hq" element={<Suspense><HQLab /></Suspense>} />}
        {ZoomLab && <Route path="/lab/zoom" element={<Suspense><ZoomLab /></Suspense>} />}
        {FilmLab && <Route path="/lab/film" element={<Suspense><FilmLab /></Suspense>} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
