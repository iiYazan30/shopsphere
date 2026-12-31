import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { availableItemCount, useCart } from '../app/cart'
import { money } from '../money'
import { ProductThumb } from './ProductThumb'

export function CartNotice() {
  const { cart, notice, dismissNotice } = useCart()

  const box = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLElement>(null)

  useEffect(() => {
    const element = document.activeElement
    if (element instanceof HTMLElement && element.closest('main')) trigger.current = element
  }, [notice])

  // For the keyboard the notice stands right after the button that opened it, and goes away when focus moves on,
  // so it never covers what has focus.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      const inside = box.current?.contains(document.activeElement)
      if (event.key === 'Escape') {
        if (inside) trigger.current?.focus()
        dismissNotice()
      }
      if (event.key !== 'Tab' || !trigger.current?.isConnected) return
      const stops = [...box.current?.querySelectorAll<HTMLElement>('a, button') ?? []]
      if (!event.shiftKey && document.activeElement === trigger.current) {
        event.preventDefault()
        stops[0]?.focus()
      } else if (document.activeElement === stops[event.shiftKey ? 0 : stops.length - 1]) {
        if (event.shiftKey) event.preventDefault()
        trigger.current.focus()
      }
    }
    function onFocus(event: FocusEvent) {
      const target = event.target as HTMLElement
      if (target !== trigger.current && target.closest('main') && target.matches(':focus-visible')) dismissNotice()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocus)
    }
  }, [dismissNotice])

  function close() {
    trigger.current?.focus()
    dismissNotice()
  }

  if (!notice || !cart?.store) return null
  const { product, quantity } = notice
  const count = availableItemCount(cart)
  const price = cart.items.find(item => item.productId === product.id)?.unitPrice ?? product.price
  const ready = cart.items.every(item => item.available)
  return <aside className="cart-notice" ref={box} aria-label="Added to cart">
    <div className="cart-notice-head">
      <p className="cart-notice-title"><span className="icon-check" aria-hidden />Added to your cart</p>
      <button className="icon-button" type="button" aria-label="Close" onClick={close}>
        <span className="icon-close" aria-hidden />
      </button>
    </div>
    <div className="cart-notice-item">
      <ProductThumb id={product.id} title={product.title} />
      <div>
        <p className="cart-notice-name">{product.title}</p>
        <p className="muted number">{quantity} in your cart · {money(price, product.currency)} each</p>
      </div>
    </div>
    <p className="cart-notice-total number">
      <span>Subtotal, {count} {count === 1 ? 'item' : 'items'}</span>
      <b>{money(cart.subtotal, cart.store.currency)}</b>
    </p>
    <div className="cart-notice-actions">
      <Link className="button button-primary" to="/cart">View cart</Link>
      {ready && <Link className="button button-outline" to="/checkout">Checkout</Link>}
    </div>
  </aside>
}
