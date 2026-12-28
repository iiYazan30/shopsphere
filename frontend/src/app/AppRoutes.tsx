import { Link, Outlet, Route, Routes } from 'react-router'
import { AdminPage } from '../features/admin/AdminPage'
import { HomePage } from '../features/home/HomePage'
import { MerchantPage } from '../features/merchant/MerchantPage'
import { StorePage } from '../features/stores/StorePage'

function Layout() {
  return (
    <>
      <a href="#main">Skip to content</a>
      <nav aria-label="Primary">
        <ul>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/merchant">Merchant dashboard</Link></li>
          <li><Link to="/admin">Admin</Link></li>
        </ul>
      </nav>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="stores/:slug" element={<StorePage />} />
        <Route path="merchant" element={<MerchantPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="*" element={<h1>Page not found</h1>} />
      </Route>
    </Routes>
  )
}
