import type { FormEvent } from 'react'
import { Link, NavLink } from 'react-router'
import type { User } from '../api/types'

type SiteHeaderProps = {
  cartCount?: number
  onSearch?: (query: string) => void
  user?: User | null
  loading?: boolean
  onSignOut?: () => void
  signingOut?: boolean
  showPrimary?: boolean
}

export function SiteHeader({ cartCount, onSearch, user, loading, onSignOut, signingOut, showPrimary = true }: SiteHeaderProps) {
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('q')
    if (typeof query === 'string') onSearch?.(query.trim())
  }

  return (
    <header className="site-header">
      <Link className="site-brand" to="/">ShopSphere</Link>
      {showPrimary && <nav className="site-nav" aria-label="Primary">
        <NavLink to="/products">Products</NavLink>
        <NavLink to="/stores">Stores</NavLink>
      </nav>}
      {onSearch && (
        <form className="site-search" role="search" onSubmit={submitSearch}>
          <input className="field" type="search" name="q" aria-label="Search products" placeholder="Search products" />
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
