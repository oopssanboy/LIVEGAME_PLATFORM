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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchUser = async () => {
    try {
      const res = await api.get('/api/v1/me')
      setUser(res.data.data)
    } catch {
      setUser(null)
    }
  }

  useEffect(() => {
    const init = async () => {
      try {
        await api.get('/sanctum/csrf-cookie')
        await fetchUser()
      } catch {
        setUser(null)
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  const login = async (email: string, password: string) => {
    await api.get('/sanctum/csrf-cookie')
    await api.post('/api/v1/login', { email, password })
    await fetchUser()
  }

  const logout = async () => {
    try {
      await api.post('/api/v1/logout')
    } finally {
      setUser(null)
    }
  }

  const refresh = async () => {
    await fetchUser()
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