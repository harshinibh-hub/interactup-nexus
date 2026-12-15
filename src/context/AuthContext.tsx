import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  clearInMemoryAuth,
  hasSessionCookieHint,
  loginStaff,
  logoutStaffSession,
  refreshStaffSession,
  registerSessionExpiredHandler,
  type AuthPortal,
  type StaffUser,
} from '../api/auth'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null)
  const [initializing, setInitializing] = useState<boolean>(() => hasSessionCookieHint())
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null)
      setSessionExpired(true)
    })
    return () => registerSessionExpiredHandler(null)
  }, [])

  useEffect(() => {
    if (!hasSessionCookieHint()) {
      return
    }

    let active = true
    refreshStaffSession()
      .then((res) => {
        if (!active) return
        setUser(res.user)
        setSessionExpired(false)
      })
      .catch(() => {
        if (!active) return
        clearInMemoryAuth()
        setUser(null)
        setSessionExpired(true)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })

    return () => {
      active = false
    }
  }, [])

  const signIn = useCallback(
    async (email: string, password: string, portal: AuthPortal): Promise<StaffUser> => {
      const response = await loginStaff({ email, password, portal })
      setUser(response.user)
      setSessionExpired(false)
      return response.user
    },
    [],
  )

  const signOut = useCallback(async () => {
    await logoutStaffSession()
    setUser(null)
    setSessionExpired(false)
  }, [])

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        sessionExpired,
        clearSessionExpired,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
