import { Link, NavLink, useLocation } from 'react-router'
import type { User } from '../api/types'
import { SearchBox, type SearchBoxProps } from './SearchBox'

type SiteHeaderProps = SearchBoxProps & {
  cartCount?: number
  user?: User | null
  loading?: boolean
  onSignOut?: () => void
  signingOut?: boolean
}

export function SiteHeader({ cartCount, user, loading, onSignOut, signingOut, match, onMatch }: SiteHeaderProps) {
  // A category, a product or one store is inside its section, but it is not that page.
  const { pathname, search } = useLocation()
  const current = (path: string) => pathname === path && !new URLSearchParams(search).get('category') ? 'page' : 'true'
  return (
    <header className="site-header">
      <Link className="site-brand" to="/">ShopSphere</Link>
      {user?.role !== 'merchant' && (
        <SearchBox match={match} onMatch={onMatch} />
      )}
      <nav className="site-places" aria-label="Shop">
        <NavLink className="button button-outline to-wall" to="/" end>Shop wall</NavLink>
        <NavLink className="button button-outline to-products" to="/products" aria-current={current('/products')}>All products</NavLink>
        <NavLink className="button button-outline to-stores" to="/stores" aria-current={current('/stores')}>All stores</NavLink>
      </nav>
      <nav className="site-links" aria-label="Account and cart">
        {user ? (
          <>
            {user.role === 'customer' && <NavLink to="/orders">My orders</NavLink>}
            {user.role === 'merchant' && <NavLink to="/merchant">My stores</NavLink>}
            {user.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
            <button type="button" disabled={signingOut} onClick={onSignOut}>Sign out</button>
          </>
        ) : !loading && <NavLink to="/signin">Sign in</NavLink>}
        {cartCount !== undefined && <Link to="/cart" className="cart-count number" aria-live="polite">Cart ({cartCount})</Link>}
      </nav>
    </header>
  )
}
