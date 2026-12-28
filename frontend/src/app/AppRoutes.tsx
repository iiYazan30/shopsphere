import { Route, Routes, useMatch } from 'react-router'
import { AdminPage } from '../features/admin/AdminPage'
import { HomePage } from '../features/home/HomePage'
import { MerchantPage } from '../features/merchant/MerchantPage'
import { StorePage } from '../features/stores/StorePage'
import { ThemePage } from '../features/theme/ThemePage'
import { sampleProducts, sampleStore } from '../sample/sample-data'
import { AppLayout } from './AppLayout'

export function AppRoutes() {
  const theme = useMatch('/theme')
  const storeBand = theme
    ? { store: sampleStore, productCount: sampleProducts.length, productsHref: '#products' }
    : undefined

  return (
    <Routes>
      <Route element={<AppLayout storeBand={storeBand} />}>
        <Route index element={<HomePage />} />
        <Route path="stores/:slug" element={<StorePage />} />
        <Route path="merchant" element={<MerchantPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="theme" element={<ThemePage />} />
        <Route path="*" element={<h1>Page not found</h1>} />
      </Route>
    </Routes>
  )
}
