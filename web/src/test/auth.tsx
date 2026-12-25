import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import type { Route } from './fetch'
import { AuthProvider } from '../portal/auth'

export const me = (role: string, abilities: string[]): Route => ({
  path: '/api/me',
  body: { id: 1, name: 'Demo', email: 'owner@example.test', role, abilities },
})
export const OWNER = me('owner', ['approve-actions', 'manage-knowledge', 'generate-reports', 'manage-users', 'manage-forms', 'export-data', 'manage-agents', 'send-documents', 'run-teams'])
export const DIRECTOR = me('director', ['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'export-data', 'manage-agents', 'send-documents', 'run-teams'])
export const MANAGER = me('manager', ['approve-actions', 'manage-forms', 'run-teams'])
export const VIEWER = me('viewer', [])

export const renderWithAuth = (ui: ReactElement) => render(<AuthProvider>{ui}</AuthProvider>)
