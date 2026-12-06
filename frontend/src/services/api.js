export const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

// La sesión viaja en una cookie HttpOnly (#15): el navegador la envía sola, así que
// aquí no se guarda ningún token y solo hay que pedir que se incluyan las cookies.
export const apiCall = async (endpoint, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...options.headers }

  const response = await fetch(API_BASE_URL + endpoint, { ...options, headers, credentials: 'include' })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'API error' }))
    throw new Error(error.error || 'API error')
  }
  if (response.status === 204) return null
  return response.json()
}
