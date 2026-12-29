import { Route, Routes } from 'react-router'
import { AccountPage, RolePage } from '../features/account/AccountPage'
import { CartPage } from '../features/cart/CartPage'
import { CheckoutPage } from '../features/cart/CheckoutPage'
import { HomePage } from '../features/home/HomePage'
import { OrdersPage, OrderDetailPage } from '../features/orders/OrdersPage'
import { ProductPage } from '../features/products/ProductPage'
import { ProductsPage } from '../features/products/ProductsPage'
import { StorePage } from '../features/stores/StorePage'
import { StoresPage } from '../features/stores/StoresPage'
import { ThemePage } from '../features/theme/ThemePage'
import { NotFound } from '../components/States'
import { AppLayout } from './AppLayout'
import { CartProvider } from './cart'
import { CustomerRoute } from './CustomerRoute'
import { SessionProvider } from './session'

export function AppRoutes() {
  return (
    <SessionProvider>
      <CartProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="products/:productId" element={<ProductPage />} />
            <Route path="stores" element={<StoresPage />} />
            <Route path="stores/:slug" element={<StorePage />} />
            <Route path="signin" element={<AccountPage mode="signin" />} />
            <Route path="register" element={<AccountPage mode="register" />} />
            <Route path="cart" element={<CustomerRoute feature="cart"><CartPage /></CustomerRoute>} />
            <Route path="checkout" element={<CustomerRoute feature="checkout page"><CheckoutPage /></CustomerRoute>} />
            <Route path="orders" element={<CustomerRoute feature="orders page"><OrdersPage /></CustomerRoute>} />
            <Route path="orders/:orderId" element={<CustomerRoute feature="orders page"><OrderDetailPage /></CustomerRoute>} />
            <Route path="merchant" element={<RolePage role="merchant" />} />
            <Route path="admin" element={<RolePage role="admin" />} />
            <Route path="theme" element={<ThemePage />} />
            <Route path="*" element={<div className="page-content"><NotFound /></div>} />
          </Route>
        </Routes>
      </CartProvider>
    </SessionProvider>
  )
}
