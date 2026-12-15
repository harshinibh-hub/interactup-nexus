import { createContext, useContext } from 'react'
import type { AuthPortal, StaffUser } from '../api/auth'

export interface AuthContextValue {
  user: StaffUser | null
  initializing: boolean
  sessionExpired: boolean
  clearSessionExpired: () => void
  signIn: (email: string, password: string, portal: AuthPortal) => Promise<StaffUser>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
