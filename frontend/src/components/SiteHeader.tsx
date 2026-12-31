import { Link, NavLink } from 'react-router'
import type { User } from '../api/types'
import { SearchBox, type SearchBoxProps } from './SearchBox'
import { CategoryDialog } from './CategoryDialog'

type SiteHeaderProps = SearchBoxProps & {
  cartCount?: number
  user?: User | null
  loading?: boolean
  onSignOut?: () => void
  signingOut?: boolean
  showPrimary?: boolean
}

export function SiteHeader({ cartCount, user, loading, onSignOut, signingOut, match, onMatch, showPrimary = true }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <Link className="site-brand" to="/">ShopSphere</Link>
      {user?.role !== 'merchant' && (
        <SearchBox match={match} onMatch={onMatch} />
      )}
      <div className="site-places">
        <NavLink className="button button-outline open-wall" to="/" end>Shop wall</NavLink>
        {showPrimary && <CategoryDialog />}
      </div>
      <nav className="site-links" aria-label="Site">
        {showPrimary && <NavLink to="/stores">Stores</NavLink>}
        {user ? (
          <>
            <span className="account-name">{user.fullName}</span>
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
