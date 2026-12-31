import { useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { CartItem } from '../../api/types'
import { useCart } from '../../app/cart'
import { usePageTitle } from '../../app/usePageTitle'
import { OrderTotals } from '../../components/OrderTotals'
import { ProductThumb } from '../../components/ProductThumb'
import { QuantityStepper } from '../../components/QuantityStepper'
import { ErrorState, LoadingState } from '../../components/States'
import { money } from '../../money'

export function CartPage() {
  usePageTitle('Cart')
  const { cart, pending, error, reload } = useCart()
  const navigate = useNavigate()
  const unavailable = cart?.items.some(item => !item.available)
  const store = cart?.store
  const storePath = store && `/stores/${encodeURIComponent(store.slug)}`

  return <div className="page-content order-page">
    <h1 className="order-heading band-dark">Cart</h1>
    {!!error && <ErrorState detail="We could not load your cart." onRetry={() => void reload().catch(() => {})} />}
    {!cart && !error && <LoadingState label="Loading your cart" />}
    {cart && (cart.items.length ? <div className="cart-layout">
      <div className="cart-main">
        {store && storePath && <p className="cart-store">Sold by <Link className="order-link" to={storePath}>{store.name}</Link></p>}
        <ul className="order-lines" aria-label="Cart items">
          {cart.items.map(item => <CartRow key={item.productId} item={item} currency={store?.currency} />)}
        </ul>
      </div>
      <section className="order-summary panel" aria-label="Cart summary">
        <h2>Summary</h2>
        {store && <OrderTotals {...cart} currency={store.currency} />}
        {unavailable && <p id="cart-unavailable">Update or remove unavailable items before checkout.</p>}
        <button className="button button-primary button-wide" type="button" disabled={pending || !!unavailable || !!error || !store}
          aria-describedby={unavailable ? 'cart-unavailable' : undefined}
          onClick={() => void navigate('/checkout')}>Go to checkout</button>
        {storePath && <Link className="button button-quiet button-wide" to={storePath}>Keep shopping in this store</Link>}
      </section>
    </div> : <div className="content-state empty-shelf">
      <h2 role="status">Your cart is empty.</h2>
      <p>Open a shelf and add something you like.</p>
      <Link className="button button-primary" to="/products">Browse products</Link>
    </div>)}
  </div>
}

function CartRow({ item, currency }: { item: CartItem; currency?: string }) {
  const { productId, stockQty, quantity, available } = item
  const title = item.title ?? `Product ${productId}`
  const { setQuantity, remove } = useCart()
  const reasonId = useId()
  const max = Math.min(stockQty, 99)
  const canAdjust = !!item.title && max > 0 && (available || quantity > stockQty)
  const request = useRef<{ value: number } | null>(null)
  const removing = useRef(false)
  const [requested, setRequested] = useState<number>()
  const [draft, setDraft] = useState<string>()
  const [isRemoving, setIsRemoving] = useState(false)
  const [error, setError] = useState('')
  const current = requested ?? quantity

  async function change(value: number) {
    setDraft(undefined)
    if (!canAdjust || removing.current || !Number.isInteger(value) || value < 1) return
    const next = Math.min(value, max)
    if (next === (request.current?.value ?? quantity)) return
    const changeRequest = { value: next }
    request.current = changeRequest
    setRequested(next)
    setError('')
    try {
      await setQuantity(productId, next)
    } catch (failure) {
      if (request.current === changeRequest) setError(failure instanceof Error ? failure.message : 'We could not update the quantity.')
    } finally {
      if (request.current === changeRequest) {
        request.current = null
        setRequested(undefined)
      }
    }
  }

  async function removeItem() {
    if (removing.current) return
    removing.current = true
    setIsRemoving(true)
    setError('')
    try {
      await remove(productId)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We could not remove this product.')
    } finally {
      removing.current = false
      setIsRemoving(false)
    }
  }

  const unitPrice = currency && item.unitPrice !== null ? money(item.unitPrice, currency) : null
  return <li className="order-line">
    <div className="order-line-product">
      <ProductThumb id={productId} title={title} />
      <div>
        <Link className="order-link" to={`/products/${productId}`}>{title}</Link>
        {unitPrice && <p className="number">{unitPrice} each</p>}
        {!available && <p className="problem" id={reasonId}>
          {item.title && stockQty < quantity ? `Only ${stockQty} left` : 'No longer sold'}
        </p>}
      </div>
    </div>
    <div className="cart-line-actions">
      <QuantityStepper title={title} current={current} max={max}
        onStep={delta => void change((request.current?.value ?? quantity) + delta)}
        input={{
          'aria-describedby': !available ? reasonId : undefined,
          value: draft ?? current,
          disabled: !canAdjust || isRemoving,
          onChange: event => setDraft(event.target.value),
          onBlur: event => { if (draft !== undefined) void change(event.currentTarget.valueAsNumber) },
          onKeyDown: event => {
            if (event.key === 'Enter' && draft !== undefined) {
              event.preventDefault()
              void change(event.currentTarget.valueAsNumber)
            }
          },
        }} />
      {currency && item.lineTotal !== null && <p className={available ? 'line-total number' : 'line-total number muted'}>{money(item.lineTotal, currency)}</p>}
      <button className="button button-quiet" type="button" aria-label={`Remove ${title}`}
        disabled={isRemoving} onClick={() => void removeItem()}>Remove</button>
    </div>
    {error && <p className="problem" role="alert">{error}</p>}
  </li>
}
