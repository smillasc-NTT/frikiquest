import { createContext, useState, useEffect } from 'react'
import { authService } from '../services/authService'

export const AuthContext = createContext()

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Versiones anteriores guardaban el token en localStorage; ya no se usa.
    localStorage.removeItem('token')
    refreshUser().finally(() => setLoading(false))
  }, [])

  // La sesión está en la cookie HttpOnly: si es válida, /me devuelve el usuario.
  const refreshUser = async () => {
    try {
      const data = await authService.getMe()
      setUser(data)
    } catch {
      setUser(null)
    }
  }

  const login = async (email, password) => {
    const data = await authService.login(email, password)
    setUser(data.user)
    return data
  }

  const signup = async (name, email, password) => {
    return authService.signup(name, email, password)
  }

  const logout = async () => {
    try {
      await authService.logout()
    } catch {}
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}
