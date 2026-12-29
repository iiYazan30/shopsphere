import type { FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import type { User } from '../api/types'

type SiteHeaderProps = {
  cartCount?: number
  user?: User | null
  loading?: boolean
  onSignOut?: () => void
  signingOut?: boolean
  showPrimary?: boolean
}

export function SiteHeader({ cartCount, user, loading, onSignOut, signingOut, showPrimary = true }: SiteHeaderProps) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const query = pathname === '/search' ? new URLSearchParams(search).get('q') ?? '' : ''

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('q') as HTMLInputElement
    const text = input.value.trim()
    input.value = text
    const params = new URLSearchParams(text ? { q: text } : {})
    void navigate({ pathname: '/search', search: params.toString() })
  }

  return (
    <header className="site-header">
      <Link className="site-brand" to="/">ShopSphere</Link>
      {showPrimary && <nav className="site-nav" aria-label="Primary">
        <NavLink to="/products">Products</NavLink>
        <NavLink to="/stores">Stores</NavLink>
      </nav>}
      {user?.role !== 'merchant' && (
        <form className="site-search" role="search" aria-label="Product search" onSubmit={submitSearch}>
          <input className="field" type="search" name="q" maxLength={100} key={query} defaultValue={query} aria-label="Search products" placeholder="Search products" />
          <button className="button" type="submit">Search</button>
        </form>
      )}
      <div className="site-account">
        {user ? (
          <>
            <span className="account-name">{user.fullName}</span>
            {user.role === 'customer' && <NavLink to="/orders">My orders</NavLink>}
            {user.role === 'merchant' && <NavLink to="/merchant">My stores</NavLink>}
            {user.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
            <button className="button button-outline" type="button" disabled={signingOut} onClick={onSignOut}>Sign out</button>
          </>
        ) : !loading && <NavLink to="/signin">Sign in</NavLink>}
        {cartCount !== undefined && <Link to="/cart" className="cart-count number" aria-live="polite">Cart ({cartCount})</Link>}
      </div>
    </header>
  )
}
