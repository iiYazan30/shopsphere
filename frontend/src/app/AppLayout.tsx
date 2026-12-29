import { useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { SiteHeader } from '../components/SiteHeader'
import { StoreBand } from '../components/StoreBand'
import { sampleProducts, sampleStore } from '../sample/sample-data'
import { StitchDefs, Stitched } from '../theme/Stitched.jsx'
import { footerBand } from '../theme/stitch.js'
import { useSession } from './session'
import { availableItemCount, useCart } from './cart'
import { usePageFocus } from './usePageTitle'

export function AppLayout() {
  const { pathname } = useLocation()
  const main = usePageFocus()
  const theme = pathname === '/theme'
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const { user, status, signOut } = useSession()
  const merchantPage = user?.role === 'merchant' && (pathname === '/merchant' || pathname.startsWith('/merchant/'))
  const { cart } = useCart()
  const cartCount = !user || user.role === 'customer'
    ? availableItemCount(cart)
    : undefined
  const navigate = useNavigate()
  const footerArt = useMemo(() => footerBand(), [])

  function search(query: string) {
    const params = new URLSearchParams(query ? { q: query } : {})
    void navigate({ pathname: '/theme', search: params.toString() })
  }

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
      <StitchDefs />
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader user={user} loading={status === 'loading'} onSignOut={() => void logout()} signingOut={signingOut}
        cartCount={cartCount} onSearch={theme ? search : undefined} showPrimary={!merchantPage} />
      {signOutError && <p className="header-error" role="alert">{signOutError}</p>}
      <main id="main" tabIndex={-1} ref={main}>
        {theme && <StoreBand store={sampleStore} description={`${sampleProducts.length} products`} productsHref="#products" />}
        <Outlet />
      </main>
      <footer>
        <Stitched art={footerArt} cover className="footer-band" />
      </footer>
    </>
  )
}
