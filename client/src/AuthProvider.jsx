import { useEffect, useState } from 'react'
import { AuthContext } from './AuthContext'
import { fetchJson } from './api'

export default function AuthProvider({ children }) {
  const [session, setSession] = useState({ loading: true })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const expire = () => setSession({ user: null })
    window.addEventListener('session-expired', expire)
    fetchJson('/auth/me', { signal }).then(({ user }) => {
      if (!signal.aborted) setSession({ user })
    }).catch(error => {
      if (!signal.aborted) setSession(error.status === 401 ? { user: null } : { failed: true })
    })
    return () => {
      controller.abort()
      window.removeEventListener('session-expired', expire)
    }
  }, [attempt])

  async function authenticate(action, body) {
    const { user } = await fetchJson('/auth/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    setSession({ user: user ?? null })
  }

  function retry() {
    setSession({ loading: true })
    setAttempt(value => value + 1)
  }

  return <AuthContext.Provider value={{ ...session, authenticate, retry }}>
    {children}
  </AuthContext.Provider>
}
