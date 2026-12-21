import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import api from '../lib/api'

export type User = {
  id: number
  name: string
  email: string
  role?: string
  is_active?: boolean
}

type AuthContextValue = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

let initialAuthPromise: Promise<User | null> | null = null

async function fetchCurrentUser(): Promise<User | null> {
  try {
    const res = await api.get('/api/v1/me')
    return res.data.data
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    const init = async () => {
      if (!initialAuthPromise) {
        initialAuthPromise = fetchCurrentUser()
      }
      const u = await initialAuthPromise
      if (!cancelled) {
        setUser(u)
        setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [])

  const login = async (email: string, password: string) => {
    await api.get('/sanctum/csrf-cookie')
    await api.post('/api/v1/login', { email, password })
    const u = await fetchCurrentUser()
    setUser(u)
  }

  const logout = async () => {
    try {
      await api.post('/api/v1/logout')
    } finally {
      setUser(null)
      initialAuthPromise = null 
    }
  }

  const refresh = async () => {
    const u = await fetchCurrentUser()
    setUser(u)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}