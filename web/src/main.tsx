import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { HomePage } from './site/HomePage'
import { applyMotion } from './three/motion'
import { applyStoredTheme } from './theme/ThemeToggle'
import './index.css'

applyStoredTheme()
applyMotion()

// The website is the first chunk; everything behind it comes when it is opened.
const WorldRoute = lazy(() => import('./site/WorldRoute'))
const PortalApp = lazy(() => import('./PortalApp'))
const ProposalPage = lazy(() => import('./client/ProposalPage').then((m) => ({ default: m.ProposalPage })))

// Dev only: the 3D scene with a slider for every state. Left out of production builds.
const HQLab = import.meta.env.DEV
  ? lazy(() => import('./three/lab/HQLab').then((m) => ({ default: m.HQLab })))
  : null
const ZoomLab = import.meta.env.DEV
  ? lazy(() => import('./three/zoom/lab/ZoomLab').then((m) => ({ default: m.ZoomLab })))
  : null

const waiting = <div className="min-h-svh bg-ink" />

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Suspense fallback={waiting}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/diensten" element={<Navigate to="/#chatbots" replace />} />
          <Route path="/diensten/:key" element={<WorldRoute />} />
          <Route path="/d" element={<ProposalPage />} />
          <Route path="/demo" element={<Navigate to="/" replace />} />
          <Route path="/portal/*" element={<PortalApp />} />
          {HQLab && <Route path="/lab/hq" element={<HQLab />} />}
          {ZoomLab && <Route path="/lab/zoom" element={<ZoomLab />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
)
