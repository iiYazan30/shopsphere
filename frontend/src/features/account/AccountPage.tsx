import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import type { User } from '../../api/types'
import { useSession } from '../../app/session'
import { usePageTitle } from '../../app/usePageTitle'
import { ErrorState, LoadError, LoadingState, NotFound } from '../../components/States'

const countries = [
  ['PS', 'Palestine'], ['JO', 'Jordan'], ['EG', 'Egypt'], ['SA', 'Saudi Arabia'],
  ['AE', 'United Arab Emirates'], ['TR', 'Türkiye'], ['DE', 'Germany'],
  ['GB', 'United Kingdom'], ['IN', 'India'], ['US', 'United States'],
]

function destination(user: User, next: string | null) {
  if (next?.startsWith('/') && !next.startsWith('//') && !/[\\\u0000-\u001f\u007f]/.test(next)) return next
  if (user.role === 'merchant') return '/merchant'
  if (user.role === 'admin') return '/admin'
  return '/'
}

type Mode = 'signin' | 'register'

export function AccountPage({ mode }: { mode: Mode }) {
  const { status, user, error, reload } = useSession()
  const [params] = useSearchParams()
  const title = mode === 'signin' ? 'Sign in' : 'Register'
  usePageTitle(title)

  if (user) return <Navigate to={destination(user, mode === 'signin' ? params.get('next') : null)} replace />
  return (
    <div className="page-content account-page">
      <h1>{title}</h1>
      {status === 'loading' ? <LoadingState label="Checking your session" />
        : error ? <LoadError error={error} detail="We could not check your session." onRetry={reload} />
          : <AccountForm key={mode} mode={mode} />}
    </div>
  )
}

function AccountForm({ mode }: { mode: Mode }) {
  const { signIn, register, registerMerchant } = useSession()
  const form = useRef<HTMLFormElement>(null)
  const signingIn = mode === 'signin'
  const [merchant, setMerchant] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const value = (name: string) => String(fields.get(name) ?? '')
    const credentials = { email: value('email').trim(), password: value('password') }
    setSending(true)
    setError('')
    setErrors({})
    try {
      if (signingIn) {
        await signIn(credentials)
      } else {
        const values = { ...credentials, fullName: value('fullName').trim() }
        if (merchant) {
          await registerMerchant({ ...values, businessName: value('businessName').trim(), countryCode: value('countryCode') })
        } else {
          await register(values)
        }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We could not submit the form.')
      if (failure instanceof ApiError) setErrors(failure.problem?.errors ?? {})
    } finally {
      setSending(false)
    }
  }

  function fieldProps(name: string, hint?: string) {
    return {
      id: name,
      name,
      required: true,
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': [hint, errors[name] ? `${name}-error` : undefined].filter(Boolean).join(' ') || undefined,
    }
  }

  function fieldError(name: string) {
    return errors[name] && <p className="problem" id={`${name}-error`}>{errors[name]}</p>
  }

  return (
    <>
      {error && <p role="alert" className="problem">{error}</p>}
      <form className="account-form" ref={form} onSubmit={submit}>
        {!signingIn && (
          <div className="account-field">
            <label htmlFor="fullName">Full name</label>
            <input className="field" {...fieldProps('fullName')} autoComplete="name" maxLength={120} />
            {fieldError('fullName')}
          </div>
        )}
        <div className="account-field">
          <label htmlFor="email">Email</label>
          <input className="field" {...fieldProps('email')} type="email" autoComplete={signingIn ? 'username' : 'email'} maxLength={signingIn ? undefined : 190} />
          {fieldError('email')}
        </div>
        <div className="account-field">
          <label htmlFor="password">Password</label>
          <input className="field" {...fieldProps('password', signingIn ? undefined : 'password-hint')} type="password"
            autoComplete={signingIn ? 'current-password' : 'new-password'} minLength={signingIn ? undefined : 8}
            maxLength={signingIn ? undefined : 72} />
          {!signingIn && <p className="muted" id="password-hint">Use at least 8 characters.</p>}
          {fieldError('password')}
        </div>
        {!signingIn && (
          <fieldset className="account-choice">
            <legend>I want to:</legend>
            <label><input type="radio" name="accountType" value="shop" checked={!merchant} onChange={() => setMerchant(false)} /> Shop</label>
            <label><input type="radio" name="accountType" value="store" checked={merchant} onChange={() => setMerchant(true)} /> Open a store</label>
          </fieldset>
        )}
        {!signingIn && merchant && (
          <>
            <div className="account-field">
              <label htmlFor="businessName">Business name</label>
              <input className="field" {...fieldProps('businessName')} autoComplete="organization" maxLength={120} />
              {fieldError('businessName')}
            </div>
            <div className="account-field">
              <label htmlFor="countryCode">Country</label>
              <select className="field" {...fieldProps('countryCode')} autoComplete="country" defaultValue="">
                <option value="" disabled>Choose a country</option>
                {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
              {fieldError('countryCode')}
            </div>
          </>
        )}
        <button className="button" type="submit" disabled={sending}>
          {sending ? (signingIn ? 'Signing in…' : 'Creating account…') : signingIn ? 'Sign in' : 'Create account'}
        </button>
      </form>
      {signingIn && <Link to="/register">Register</Link>}
    </>
  )
}

export function RolePage({ role }: { role: 'merchant' | 'admin' }) {
  const { status, user, error, reload } = useSession()
  const { pathname, search } = useLocation()
  const heading = role === 'merchant' ? 'My stores' : 'Admin'
  usePageTitle(heading)
  if (status === 'guest' && !error) {
    return <Navigate to={`/signin?next=${encodeURIComponent(pathname + search)}`} replace />
  }
  return (
    <div className="page-content account-page">
      {error instanceof ApiError && error.status === 404 ? <NotFound /> : <h1>{heading}</h1>}
      {status === 'loading' && <LoadingState label="Checking your session" />}
      {!!error && !(error instanceof ApiError && error.status === 404) && (
        <ErrorState detail="We could not check your session." onRetry={reload} />
      )}
      {user && (user.role === role
        ? <p>{role === 'merchant' ? 'Manage your stores here.' : 'Manage ShopSphere stores here.'}</p>
        : <p>{role === 'merchant' ? 'This page is for merchants.' : 'This page is for the admin.'}</p>)}
    </div>
  )
}
