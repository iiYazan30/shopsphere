import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Product } from '../api/types'
import { useOptionalCart, useCart } from '../app/cart'
import { useSession } from '../app/session'
import { signInPath } from '../app/signInPath'

export function AddToCart({ product, withQuantity = false }: { product: Product; withQuantity?: boolean }) {
  return useOptionalCart() && <AddControl key={product.id} product={product} withQuantity={withQuantity} />
}

function AddControl({ product, withQuantity }: { product: Product; withQuantity: boolean }) {
  const { user, status } = useSession()
  const { add } = useCart()
  const location = useLocation()
  const navigate = useNavigate()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const inFlight = useRef(false)
  const [sending, setSending] = useState(false)
  const [quantity, setQuantity] = useState('1')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const limit = Math.min(product.stockQty, 99)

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
      void navigate(signInPath(location))
      return
    }
    inFlight.current = true
    setSending(true)
    setMessage('')
    setError('')
    try {
      const result = await add(product, amount, () => { restoreFocus.current = true })
      if (result) setMessage(result.atLimit
        ? `You already have the maximum available quantity (${result.quantity}) in your cart.`
        : `Added. ${result.quantity} in your cart.`)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We could not add this product.')
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <form className={withQuantity ? 'add-product add-product-detail' : 'add-product'} onSubmit={event => {
      event.preventDefault()
      const amount = withQuantity ? Number(quantity) : 1
      if (Number.isInteger(amount) && amount >= 1 && amount <= limit) void submit(amount)
    }}>
      {withQuantity && <div className="account-field">
        <label htmlFor={id}>Quantity</label>
        <input id={id} className="field quantity-field" type="number" min={1} max={limit} required
          value={quantity} disabled={sending} onChange={event => setQuantity(event.target.value)} />
      </div>}
      <button ref={button} className="button" type="submit" aria-label={`Add to cart: ${product.title}`}
        disabled={sending || status === 'loading'}>{withQuantity ? 'Add to cart' : <span className="add-plus" aria-hidden="true" />}</button>
      <p className="add-feedback" aria-live="polite">{message}{error && <span className="problem">{error}</span>}</p>
    </form>
  )
}
