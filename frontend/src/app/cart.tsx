import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { ApiError, apiFetch, type ApiPath } from '../api/client'
import type { Cart, Product } from '../api/types'
import { CartNotice } from '../components/CartNotice'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useSession } from './session'

type AddResult = { quantity: number; atLimit: boolean } | undefined
type CartContextValue = {
  cart: Cart | undefined
  notice: { product: Product; quantity: number } | undefined
  dismissNotice: () => void
  error: unknown
  pending: boolean
  reload: () => Promise<Cart>
  setQuantity: (productId: number, quantity: number, replace?: boolean) => Promise<Cart>
  remove: (productId: number) => Promise<Cart>
  add: (product: Product, quantity: number, onPrompt: () => void) => Promise<AddResult>
}

const CartContext = createContext<CartContextValue | null>(null)

export function availableItemCount(cart: Cart | undefined) {
  return cart?.items.reduce((count, item) => count + (item.available ? item.quantity : 0), 0) ?? 0
}

export function useOptionalCart() {
  return useContext(CartContext)
}

export function useCart() {
  const context = useOptionalCart()
  if (!context) throw new Error('CartProvider is missing')
  return context
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const customerId = user?.role === 'customer' ? user.id : undefined
  const queue = useMemo(() => ({
    tail: Promise.resolve(),
    controller: new AbortController(),
    cart: undefined as Cart | undefined,
  }), [customerId])
  const [result, setResult] = useState<{ queue: typeof queue; cart?: Cart; error?: unknown }>()
  const [work, setWork] = useState<{ queue: typeof queue; count: number }>()
  const [prompt, setPrompt] = useState<{ storeName: string }>()
  const [notice, setNotice] = useState<CartContextValue['notice']>()
  const { pathname, search } = useLocation()
  const page = useRef(0)
  const confirmation = useRef<((replace: boolean) => void) | null>(null)

  useEffect(() => {
    // Ignore completions from adds started on a previous page.
    page.current += 1
    setNotice(undefined)
  }, [pathname, search, customerId])

  function closeDialog(replace: boolean) {
    const resolve = confirmation.current
    confirmation.current = null
    setPrompt(undefined)
    resolve?.(replace)
  }

  function confirmReplacement(name: string, onPrompt: () => void) {
    return new Promise<boolean>(resolve => {
      onPrompt()
      confirmation.current = resolve
      setPrompt({ storeName: name })
    })
  }

  function enqueue<T>(operation: (signal: AbortSignal) => Promise<T>) {
    const signal = queue.controller.signal
    setWork(current => ({ queue, count: (current?.queue === queue ? current.count : 0) + 1 }))
    const request = queue.tail.then(() => {
      signal.throwIfAborted()
      return operation(signal)
    }).finally(() => {
      setWork(current => current?.queue === queue ? { queue, count: current.count - 1 } : current)
    })
    queue.tail = request.then(() => {}, () => {})
    return request
  }

  async function read(path: ApiPath, init: RequestInit) {
    const cart = await apiFetch<Cart>(path, init)
    init.signal?.throwIfAborted()
    queue.cart = cart
    setResult({ queue, cart })
    return cart
  }

  function reload() {
    return enqueue(async signal => {
      try {
        return await read('/cart', { signal })
      } catch (error) {
        if (!signal.aborted) setResult({ queue, cart: queue.cart, error })
        throw error
      }
    })
  }

  function put(signal: AbortSignal, productId: number, quantity: number, replace = false) {
    signal.throwIfAborted()
    return read(`/cart/items/${productId}${replace ? '?replace=true' : ''}`, {
      method: 'PUT', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quantity }),
    })
  }

  useEffect(() => {
    const controller = new AbortController()
    queue.controller = controller
    if (customerId !== undefined) void reload().catch(() => {})
    return () => {
      controller.abort()
      closeDialog(false)
    }
  }, [queue])

  function add(product: Product, amount: number, onPrompt: () => void) {
    const origin = page.current
    return enqueue(async signal => {
      if (!queue.cart) await read('/cart', { signal })
      const current = queue.cart?.items.find(item => item.productId === product.id)
      const limit = Math.min(99, product.stockQty, current?.stockQty ?? Infinity)
      const previous = current?.quantity ?? 0
      if (previous >= limit) return { quantity: previous, atLimit: true }
      const quantity = Math.min(previous + amount, limit)
      const store = queue.cart?.store
      let replace = false
      if (store && store.id !== product.storeId) {
        replace = await confirmReplacement(store.name, onPrompt)
        if (!replace) return
      }
      let cart: Cart
      try {
        cart = await put(signal, product.id, quantity, replace)
      } catch (error) {
        if (replace || !(error instanceof ApiError) || error.status !== 409 ||
          error.problem?.detail !== 'The cart holds items from another store.') throw error
        const latest = await read('/cart', { signal })
        if (!latest.store || latest.store.id === product.storeId) throw error
        if (!await confirmReplacement(latest.store.name, onPrompt)) return
        cart = await put(signal, product.id, Math.min(amount, limit), true)
      }
      const added = cart.items.find(item => item.productId === product.id)
      if (added && origin === page.current) setNotice({ product, quantity: added.quantity })
      return { quantity: added?.quantity ?? 0, atLimit: false }
    })
  }

  return (
    <CartContext.Provider value={{
      cart: result?.queue === queue ? result.cart : undefined,
      notice,
      dismissNotice: () => setNotice(undefined),
      error: result?.queue === queue ? result.error : undefined,
      pending: work?.queue === queue && work.count > 0,
      reload,
      setQuantity: (id, quantity, replace) => enqueue(signal => put(signal, id, quantity, replace)),
      remove: id => enqueue(signal => read(`/cart/items/${id}`, { method: 'DELETE', signal })),
      add,
    }}>
      {children}
      {notice && pathname !== '/cart' && pathname !== '/checkout' && <CartNotice />}
      <ConfirmDialog message={prompt && `Your cart has items from ${prompt.storeName}. Start a new cart with this product?`}
        confirmLabel="Start a new cart" cancelLabel="Keep my cart" onAnswer={closeDialog} />
    </CartContext.Provider>
  )
}
