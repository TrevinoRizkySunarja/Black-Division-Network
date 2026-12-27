import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { ActivityPage } from './portal/ActivityPage'
import { AuthProvider, RequireAuth } from './portal/auth'
import { AgentPage } from './portal/company/AgentPage'
import { CompanyPage } from './portal/company/CompanyPage'
import { AccessTab } from './portal/company/section/AccessTab'
import { BoardTab } from './portal/company/section/BoardTab'
import { DepartmentSection } from './portal/company/section/DepartmentSection'
import { KnowledgeTab } from './portal/company/section/KnowledgeTab'
import { OverviewTab } from './portal/company/section/OverviewTab'
import { RunsTab } from './portal/company/section/RunsTab'
import { ForTrading, NotForTrading } from './portal/company/section/TabOf'
import { sectionPath } from './portal/company/section/section'
import { TeamTab } from './portal/company/section/TeamTab'
import { TradingPage } from './portal/company/TradingPage'
import { ConversationDetailPage, ConversationsPage } from './portal/ConversationsPage'
import { DocumentsPage } from './portal/documents/DocumentsPage'
import { ExportsPage } from './portal/ExportsPage'
import { FormsPage } from './portal/FormsPage'
import { HubPage } from './portal/HubPage'
import { InboxPage } from './portal/InboxPage'
import { KnowledgePage } from './portal/KnowledgePage'
import { LoginPage } from './portal/LoginPage'
import { PortalLayout } from './portal/PortalLayout'
import { LabDetailPage } from './portal/lab/LabDetailPage'
import { LabPage } from './portal/lab/LabPage'
import { ReportsPage } from './portal/ReportsPage'
import { RunPage } from './portal/runs/RunPage'
import { RunsPage } from './portal/runs/RunsPage'
import { Loading } from './portal/ui'
import { UsersPage } from './portal/UsersPage'

/** With the real page next to it, so the 3D worlds come along: only for who opens this tab. */
const WebsiteTab = lazy(() => import('./portal/company/section/WebsiteTab'))
const PilotTab = lazy(() => import('./portal/trading/PilotTab'))
const TestsTab = lazy(() => import('./portal/trading/TestsTab'))
const LearnTab = lazy(() => import('./portal/trading/learn/LearnTab'))

/** The desk and the lab used to stand on their own; every old address, with its filters, still arrives. */
function OldTrading() {
  const { pathname, search } = useLocation()
  const rest = pathname.replace(/^\/portal\/trading\/?/, '')
  return <Navigate to={`/portal/company/trading/${rest || 'desk'}${search}`} replace />
}

/** An address inside a department that does not exist: to its overview. */
function UnknownTab() {
  return <Navigate to={sectionPath(useParams().key ?? '')} replace />
}

/** The portal as one lazy chunk: visitors of the website never download it. */
export default function PortalApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<RequireAuth><PortalLayout /></RequireAuth>}>
          <Route index element={<InboxPage />} />
          <Route path="hub" element={<HubPage />} />
          <Route path="company" element={<CompanyPage />} />
          <Route path="company/:key" element={<DepartmentSection />}>
            <Route index element={<OverviewTab />} />
            <Route path="team" element={<TeamTab />} />
            <Route path="runs" element={<NotForTrading><RunsTab /></NotForTrading>} />
            <Route path="desk" element={<ForTrading><TradingPage /></ForTrading>} />
            <Route path="lab" element={<ForTrading><LabPage /></ForTrading>} />
            <Route path="lab/:id" element={<ForTrading><LabDetailPage /></ForTrading>} />
            <Route path="pilot/*" element={<ForTrading><Suspense fallback={<Loading tall />}><PilotTab /></Suspense></ForTrading>} />
            <Route path="tests/*" element={<ForTrading><Suspense fallback={<Loading tall />}><TestsTab /></Suspense></ForTrading>} />
            <Route path="learn/*" element={<ForTrading><Suspense fallback={<Loading tall />}><LearnTab /></Suspense></ForTrading>} />
            <Route path="board" element={<BoardTab />} />
            <Route path="knowledge" element={<KnowledgeTab />} />
            <Route path="website" element={<Suspense fallback={<Loading tall />}><WebsiteTab /></Suspense>} />
            <Route path="access" element={<AccessTab />} />
            <Route path="*" element={<UnknownTab />} />
          </Route>
          <Route path="agents/:key" element={<AgentPage />} />
          <Route path="trading/*" element={<OldTrading />} />
          <Route path="runs" element={<RunsPage />} />
          <Route path="runs/:uuid" element={<RunPage />} />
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
  )
}
