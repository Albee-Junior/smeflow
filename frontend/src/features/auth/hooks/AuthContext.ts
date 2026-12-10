import { createContext } from 'react'
import type { AuthSession } from '../services/authApi'

export interface AuthContextValue {
  session: AuthSession | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
