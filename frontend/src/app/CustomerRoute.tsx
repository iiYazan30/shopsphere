import { Navigate, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { LoadError, LoadingState } from '../components/States'
import { useSession } from './session'
import { signInPath } from './signInPath'

export function CustomerRoute({ feature, children }: { feature: string; children: ReactNode }) {
  const location = useLocation()
  const { status, user, error, reload } = useSession()
  if (status === 'guest' && !error) return <Navigate to={signInPath(location)} replace />
  if (user?.role === 'customer' && status === 'user') return children

  return <div className="page-content">
    {status === 'loading' ? <LoadingState label="Checking your session" />
      : error ? <LoadError error={error} detail="We could not check your session." onRetry={reload} />
        : <p>The {feature} is for customers.</p>}
  </div>
}
