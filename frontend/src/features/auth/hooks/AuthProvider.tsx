import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext } from './AuthContext'
import { AuthApiError, authRequest, readAuthSession, type AuthSession } from '../services/authApi'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setSession(await readAuthSession())
    } catch (requestError) {
      if (requestError instanceof AuthApiError && requestError.status === 401) {
        setSession(null)
      } else {
        setError(requestError instanceof Error ? requestError.message : 'Could not verify your session.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  const signOut = useCallback(async () => {
    await authRequest('/auth/logout', { method: 'POST' })
    setSession(null)
  }, [])

  const value = useMemo(() => ({ session, loading, error, refresh, signOut }), [session, loading, error, refresh, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
