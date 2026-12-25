import { Navigate, Route, Routes } from 'react-router'
import { ActivityPage } from './portal/ActivityPage'
import { AuthProvider, RequireAuth } from './portal/auth'
import { AgentPage } from './portal/company/AgentPage'
import { CompanyPage } from './portal/company/CompanyPage'
import { DepartmentPage } from './portal/company/DepartmentPage'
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
import { UsersPage } from './portal/UsersPage'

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
          <Route path="company/:key" element={<DepartmentPage />} />
          <Route path="agents/:key" element={<AgentPage />} />
          <Route path="trading" element={<TradingPage />} />
          <Route path="trading/lab" element={<LabPage />} />
          <Route path="trading/lab/:id" element={<LabDetailPage />} />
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
