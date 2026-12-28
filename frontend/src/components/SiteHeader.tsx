import type { FormEvent } from 'react'
import { Link, NavLink } from 'react-router'

type SiteHeaderProps = {
  cartCount: number
  links: readonly { to: string; label: string }[]
  onSearch: (query: string) => void
}

export function SiteHeader({ cartCount, links, onSearch }: SiteHeaderProps) {
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('q')
    if (typeof query === 'string') onSearch(query.trim())
  }

  return (
    <header className="site-header">
      <Link className="site-brand" to="/">ShopSphere</Link>
      <form className="site-search" role="search" onSubmit={submitSearch}>
        <input className="field" type="search" name="q" aria-label="Search products" placeholder="Search products" />
        <button className="button" type="submit">Search</button>
      </form>
      <nav className="site-nav" aria-label="Primary">
        {links.map(({ to, label }) => <NavLink key={to} to={to}>{label}</NavLink>)}
      </nav>
      <span className="cart-count number" aria-live="polite">Cart ({cartCount})</span>
    </header>
  )
}
