import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ApiError, sendJson } from '../../api/client'
import type { PlacedOrder } from '../../api/types'
import { availableItemCount, useCart } from '../../app/cart'
import { usePageTitle } from '../../app/usePageTitle'
import { OrderTotals } from '../../components/OrderTotals'
import { ProductThumb } from '../../components/ProductThumb'
import { ErrorState, LoadingState } from '../../components/States'
import { money } from '../../money'
import { countries } from '../account/countries'

type CheckoutDetails = { paymentMethod: string; expectedTotal: number; city: string; countryCode: string }

export function CheckoutPage() {
  usePageTitle('Checkout')
  const { cart, pending, error: cartError, reload } = useCart()
  const navigate = useNavigate()
  const attempt = useRef<{ key: string; snapshot: string; details: CheckoutDetails } | null>(null)
  const inFlight = useRef(false)
  const [sending, setSending] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const store = cart?.store
  const unavailable = cart?.items.some(item => !item.available)
  const itemCount = availableItemCount(cart)
  const snapshot = cart ? JSON.stringify([cart.store, cart.total, cart.subtotal, cart.shippingFee,
    [...cart.items].sort((left, right) => left.productId - right.productId)]) : ''

  useEffect(() => {
    if (attempt.current && attempt.current.snapshot !== snapshot) {
      attempt.current = null
      setRetrying(false)
    }
  }, [snapshot])

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cart?.items.length || !store || cartError || unavailable || pending || inFlight.current) return
    const form = new FormData(event.currentTarget)
    const city = String(form.get('city') ?? '').trim()
    if (!city) {
      setError('Enter a city.')
      return
    }
    const details: CheckoutDetails = {
      paymentMethod: String(form.get('paymentMethod') ?? ''),
      expectedTotal: cart.total,
      city,
      countryCode: String(form.get('countryCode') ?? ''),
    }
    inFlight.current = true
    setSending(true)
    setError('')
    setConflict(false)
    let placed: PlacedOrder
    try {
      if (!attempt.current || attempt.current.snapshot !== snapshot) {
        attempt.current = { key: crypto.randomUUID(), snapshot, details }
      }
      placed = await sendJson<PlacedOrder>('POST', '/checkout', attempt.current.details, { 'Idempotency-Key': attempt.current.key })
    } catch (failure) {
      const retry = !(failure instanceof ApiError) || failure.status >= 500
      if (!retry) attempt.current = null
      setRetrying(retry && attempt.current?.snapshot === snapshot)
      setError(failure instanceof ApiError ? failure.message : 'We could not confirm your order. Try placing it again.')
      if (failure instanceof ApiError && failure.status === 409) {
        setConflict(true)
        await reload().catch(() => {})
      }
      inFlight.current = false
      setSending(false)
      return
    }
    await reload().catch(() => {})
    void navigate(`/orders/${placed.id}?placed=1`, { replace: true })
  }

  if (cart && !cart.items.length && !sending && !conflict) return <Navigate to="/cart" replace />

  return <div className="page-content order-page">
    <h1 className="order-heading band-dark">Checkout</h1>
    {error && <p className="problem" role="alert">{error}</p>}
    {!!cartError && <ErrorState detail="We could not load your cart." onRetry={() => void reload().catch(() => {})} />}
    {!cart && !cartError && <LoadingState label="Loading your cart" />}
    {cart && store && cart.items.length > 0 && <div className="checkout-layout">
      <section className="order-summary panel" aria-labelledby="checkout-summary">
        <h2 id="checkout-summary">Order summary</h2>
        <p>{store.name} · {itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
        <ul className="summary-items">
          {cart.items.filter(item => item.available).map(item => {
            const title = item.title ?? `Product ${item.productId}`
            return <li key={item.productId}>
              <ProductThumb id={item.productId} title={title} />
              <div>
                <p>{title}</p>
                <p className="muted number">{item.quantity} × {item.unitPrice !== null && money(item.unitPrice, store.currency)}</p>
              </div>
              <p className="number">{item.lineTotal !== null && money(item.lineTotal, store.currency)}</p>
            </li>
          })}
        </ul>
        <OrderTotals {...cart} currency={store.currency} />
        <Link className="order-link" to="/cart">Change items</Link>
      </section>
      <form className="account-form panel" onSubmit={event => void placeOrder(event)}>
        <h2>Delivery</h2>
        <div className="account-field">
          <label htmlFor="city">City</label>
          <input id="city" name="city" className="field" autoComplete="address-level2" required maxLength={80}
            readOnly={sending || retrying} />
        </div>
        <div className="account-field">
          <label htmlFor="checkout-country">Country</label>
          <select id="checkout-country" name="countryCode" className="field" autoComplete="country" required defaultValue=""
            disabled={sending || retrying}>
            <option value="" disabled>Choose a country</option>
            {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </div>
        <fieldset className="account-choice" disabled={sending || retrying}>
          <legend>Payment</legend>
          <label><input type="radio" name="paymentMethod" value="card" defaultChecked /> Card (simulated, nothing is charged)</label>
          <label><input type="radio" name="paymentMethod" value="cod" /> Cash on delivery</label>
        </fieldset>
        {unavailable && <p>Update or remove unavailable items before placing your order.</p>}
        <button className="button button-primary button-wide" type="submit" aria-busy={sending}
          disabled={sending || pending || !!cartError || !!unavailable}>
          {sending ? 'Placing your order…' : <>Place order · {money(cart.total, store.currency)}</>}
        </button>
      </form>
    </div>}
    {conflict && (!store || !cart?.items.length) && <Link className="order-link" to="/cart">Back to cart</Link>}
  </div>
}
