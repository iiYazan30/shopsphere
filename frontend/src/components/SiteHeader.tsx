import { type FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import type { User } from '../api/types'
import { findOnWall } from '../wall/sections'
import { CategoryDialog } from './CategoryDialog'

type SiteHeaderProps = {
  cartCount?: number
  user?: User | null
  loading?: boolean
  onSignOut?: () => void
  signingOut?: boolean
  showPrimary?: boolean
  match?: ReturnType<typeof findOnWall>
  onMatch?: (match: ReturnType<typeof findOnWall>) => void
}

export function SiteHeader({ cartCount, user, loading, onSignOut, signingOut, match, onMatch, showPrimary = true }: SiteHeaderProps) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const query = pathname === '/search' ? new URLSearchParams(search).get('q') ?? '' : ''

  const hint = match && (match.item ? `${match.item}: in ${match.section.name}` : match.section.name)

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
      {user?.role !== 'merchant' && (
        <form className="site-search" role="search" aria-label="Product search" onSubmit={submitSearch}>
          <input className="field" type="search" name="q" maxLength={100} key={pathname + query} defaultValue={query}
            aria-label="Search products" placeholder="Search for a mug, boots or honey" aria-describedby="search-hint"
            onChange={event => {
              if (pathname === '/') onMatch?.(findOnWall(event.target.value))
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape') return
              event.preventDefault()
              event.currentTarget.value = ''
              onMatch?.(null)
            }} />
          <p className="search-hint" id="search-hint" role="status">{hint && `${hint}. Press Enter to search all products.`}</p>
        </form>
      )}
      {showPrimary && <CategoryDialog />}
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
