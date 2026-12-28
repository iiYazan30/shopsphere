import { useMemo, useState, type ComponentProps } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { SiteHeader } from '../components/SiteHeader'
import { StoreBand } from '../components/StoreBand'
import { StitchDefs, Stitched } from '../theme/Stitched.jsx'
import { footerBand } from '../theme/stitch.js'

const links = [
  { to: '/theme', label: 'Theme' },
  { to: '/merchant', label: 'Merchant sign in' },
  { to: '/admin', label: 'Admin' },
]

export function AppLayout({ storeBand }: { storeBand?: ComponentProps<typeof StoreBand> }) {
  const [cartCount, setCartCount] = useState(0)
  const navigate = useNavigate()
  const footerArt = useMemo(() => footerBand(), [])

  function search(query: string) {
    const params = new URLSearchParams(query ? { q: query } : {})
    void navigate({ pathname: '/theme', search: params.toString() })
  }

  return (
    <>
      <StitchDefs />
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader links={links} cartCount={cartCount} onSearch={search} />
      <main id="main" tabIndex={-1}>
        {storeBand && <StoreBand {...storeBand} />}
        <div className="page-content">
          <Outlet context={() => setCartCount(count => count + 1)} />
        </div>
      </main>
      <footer>
        <Stitched art={footerArt} cover className="footer-band" />
      </footer>
    </>
  )
}
