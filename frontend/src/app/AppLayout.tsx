import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { SiteHeader } from '../components/SiteHeader'
import type { findOnWall } from '../wall/sections'
import { useSession } from './session'
import { availableItemCount, useCart } from './cart'
import { usePageFocus } from './usePageTitle'

export function AppLayout() {
  const { pathname } = useLocation()
  const { main, returning } = usePageFocus()
  const [match, setMatch] = useState<ReturnType<typeof findOnWall>>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const { user, status, signOut } = useSession()
  const merchantPage = user?.role === 'merchant' && (pathname === '/merchant' || pathname.startsWith('/merchant/'))
  const { cart } = useCart()
  const cartCount = !user || user.role === 'customer'
    ? availableItemCount(cart)
    : undefined

  useEffect(() => {
    if (pathname !== '/') setMatch(null)
  }, [pathname])

  async function logout() {
    setSigningOut(true)
    setSignOutError('')
    try {
      await signOut()
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'We could not sign you out.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader user={user} loading={status === 'loading'} onSignOut={() => void logout()} signingOut={signingOut}
        match={pathname === '/' ? match : null} onMatch={setMatch} cartCount={cartCount} showPrimary={!merchantPage} />
      {signOutError && <p className="header-error" role="alert">{signOutError}</p>}
      <main id="main" tabIndex={-1} ref={main}>
        <Outlet context={{ match: match?.section.slug, returning }} />
      </main>
      <footer className="site-footer">
        <p className="footer-brand">ShopSphere</p>
        <p className="photo-credit">Product photos: <a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html">Amazon Berkeley Objects</a> dataset,
          © Amazon.com, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Cropped, resized and in places
          retouched. Some product pictures are computer-generated. A picture shows the type of product, so some repeat.</p>
        <nav aria-label="Footer">
          <Link to="/products">All products</Link>
          <Link to="/stores">Stores</Link>
        </nav>
      </footer>
    </>
  )
}
