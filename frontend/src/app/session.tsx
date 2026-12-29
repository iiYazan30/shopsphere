import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ApiError, apiFetch, sendJson, sessionEnded } from '../api/client'
import type { Credentials, MerchantRegistration, Registration, User } from '../api/types'

type Session = {
  status: 'loading' | 'guest' | 'user'
  user: User | null
  error: unknown
  reload: () => void
  signIn: (values: Credentials) => Promise<User>
  register: (values: Registration) => Promise<User>
  registerMerchant: (values: MerchantRegistration) => Promise<User>
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    function endSession() {
      controller.abort()
      setUser(null)
      setLoading(false)
      setError(undefined)
    }
    sessionEnded.addEventListener('session-ended', endSession)
    void apiFetch<User>('/auth/me', { signal: controller.signal }).then(
      current => { if (!controller.signal.aborted) setUser(current) },
      failure => {
        if (!controller.signal.aborted && !(failure instanceof ApiError && failure.status === 401)) {
          setError(failure)
        }
      },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => {
      controller.abort()
      sessionEnded.removeEventListener('session-ended', endSession)
    }
  }, [attempt])

  async function authenticate(path: '/auth/login' | '/auth/register' | '/auth/register-merchant', values: Credentials) {
    const current = await sendJson<User>('POST', path, values)
    setUser(current)
    return current
  }

  async function signOut() {
    await sendJson<void>('POST', '/auth/logout')
    setUser(null)
  }

  return (
    <SessionContext.Provider value={{
      user,
      status: loading ? 'loading' : user ? 'user' : 'guest',
      error,
      reload: () => { setLoading(true); setError(undefined); setAttempt(value => value + 1) },
      signIn: values => authenticate('/auth/login', values),
      register: values => authenticate('/auth/register', values),
      registerMerchant: values => authenticate('/auth/register-merchant', values),
      signOut,
    }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider is missing')
  return session
}
