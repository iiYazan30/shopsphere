import { Route, Routes } from 'react-router'
import { AccountPage } from '../features/account/AccountPage'
import { AdminPage } from '../features/admin/AdminPage'
import { CartPage } from '../features/cart/CartPage'
import { CheckoutPage } from '../features/cart/CheckoutPage'
import { HomePage } from '../features/home/HomePage'
import { MerchantFrame, MerchantIndex, MerchantStores, OpenStore } from '../features/merchant/MerchantFrame'
import { MerchantOrderPage, MerchantOrders } from '../features/merchant/MerchantOrders'
import { MerchantOverview } from '../features/merchant/MerchantOverview'
import { MerchantProductPage, MerchantProducts } from '../features/merchant/MerchantProducts'
import { OrdersPage, OrderDetailPage } from '../features/orders/OrdersPage'
import { ProductPage } from '../features/products/ProductPage'
import { ProductsPage } from '../features/products/ProductsPage'
import { SearchPage } from '../features/search/SearchPage'
import { StorePage } from '../features/stores/StorePage'
import { StoresPage } from '../features/stores/StoresPage'
import { ThemePage } from '../features/theme/ThemePage'
import { NotFound } from '../components/States'
import { AppLayout } from './AppLayout'
import { CartProvider } from './cart'
import { CustomerRoute, RoleRoute } from './CustomerRoute'
import { SessionProvider } from './session'

export function AppRoutes() {
  return (
    <SessionProvider>
      <CartProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="search" element={<SearchPage />} />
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
            <Route path="merchant" element={<RoleRoute role="merchant" denial="This page is for merchants."><MerchantStores /></RoleRoute>}>
              <Route index element={<MerchantIndex />} />
              <Route path="new" element={<OpenStore />} />
              <Route path=":storeId" element={<MerchantFrame />}>
                <Route index element={<MerchantOverview />} />
                <Route path="orders" element={<MerchantOrders />} />
                <Route path="orders/:orderId" element={<MerchantOrderPage />} />
                <Route path="products" element={<MerchantProducts />} />
                <Route path="products/new" element={<MerchantProductPage create />} />
                <Route path="products/:productId" element={<MerchantProductPage />} />
              </Route>
            </Route>
            <Route path="admin" element={<RoleRoute role="admin" denial="This page is for the admin."><AdminPage /></RoleRoute>} />
            <Route path="theme" element={<ThemePage />} />
            <Route path="*" element={<div className="page-content"><NotFound /></div>} />
          </Route>
        </Routes>
      </CartProvider>
    </SessionProvider>
  )
}
