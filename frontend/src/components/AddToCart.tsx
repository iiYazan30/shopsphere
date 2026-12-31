import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Product } from '../api/types'
import { useOptionalCart, useCart } from '../app/cart'
import { useSession } from '../app/session'
import { signInPath } from '../app/signInPath'
import { QuantityStepper } from './QuantityStepper'

export function AddToCart({ product, withQuantity = false }: { product: Product; withQuantity?: boolean }) {
  return useOptionalCart() && <AddControl key={product.id} product={product} withQuantity={withQuantity} />
}

function AddControl({ product, withQuantity }: { product: Product; withQuantity: boolean }) {
  const { user, status } = useSession()
  const { add, cart } = useCart()
  const count = cart?.items.find(item => item.productId === product.id)?.quantity ?? 0
  const location = useLocation()
  const navigate = useNavigate()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const inFlight = useRef(false)
  const [state, setState] = useState<'idle' | 'sending' | 'added'>('idle')
  const sending = state === 'sending'
  const [quantity, setQuantity] = useState('1')
  const [success, setSuccess] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const limit = Math.min(product.stockQty, 99)
  // What can still be added on top of the cart.
  const room = Math.max(1, limit - count)
  const current = Number.isInteger(Number(quantity)) ? Number(quantity) : 1

  useEffect(() => {
    setQuantity(value => Number(value) > room ? String(room) : value)
  }, [room])

  useEffect(() => {
    if (state !== 'added') return
    const timer = window.setTimeout(() => setState('idle'), 1600)
    return () => window.clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (!sending && restoreFocus.current) {
      restoreFocus.current = false
      button.current?.focus()
    }
  }, [sending])

  if (limit < 1 || (user && user.role !== 'customer')) return null

  async function submit(amount: number) {
    if (inFlight.current) return
    if (!user) {
      void navigate(signInPath(location), { state: { product: product.title } })
      return
    }
    inFlight.current = true
    setState('sending')
    setSuccess('')
    setMessage('')
    setError('')
    try {
      const result = await add(product, amount, () => { restoreFocus.current = true })
      if (result?.atLimit) {
        setMessage(`You already have the maximum available quantity (${result.quantity}) in your cart.`)
      } else if (result) {
        setSuccess(`Added. ${result.quantity} in your cart.`)
        setState('added')
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We could not add this product.')
    } finally {
      inFlight.current = false
      setState(current => current === 'sending' ? 'idle' : current)
    }
  }

  const label = sending ? 'Adding…' : state === 'added' ? 'Added' : 'Add to cart'

  return (
    <form className={withQuantity ? 'add-product add-product-detail' : 'add-product'} onSubmit={event => {
      event.preventDefault()
      const amount = withQuantity ? Number(quantity) : 1
      if (Number.isInteger(amount) && amount >= 1 && amount <= room) void submit(amount)
    }}>
      {withQuantity && <div className="account-field">
        <label htmlFor={id}>Quantity</label>
        <QuantityStepper current={current} max={room}
          onStep={delta => setQuantity(String(Math.max(1, Math.min(room, current + delta))))}
          input={{ id, required: true, value: quantity, disabled: sending, onChange: event => setQuantity(event.target.value) }} />
      </div>}
      <button ref={button} className={withQuantity ? 'button button-primary add-button' : 'button add-button'}
        type="submit" aria-label={`${label}: ${product.title}${user || status === 'loading' ? '' : ' (sign in first)'}`} data-state={state} aria-busy={sending}
        aria-disabled={sending} disabled={status === 'loading'}>
        {withQuantity ? label : <>
          <span className="add-plus" aria-hidden="true" />
          {count > 0 && <span className="in-cart number" aria-hidden="true">{count}</span>}
        </>}
      </button>
      {withQuantity && count > 0 && <p className="in-cart-note number">
        {count} in your cart. <Link to="/cart">View cart</Link>
      </p>}
      <p className={success ? 'visually-hidden' : 'add-feedback'} aria-live="polite">
        {success}{message}{error && <span className="problem">{error}</span>}
      </p>
    </form>
  )
}
