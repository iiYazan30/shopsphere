import { money } from '../money'

export function OrderTotals({ currency, subtotal, shippingFee, discount = 0, total }: {
  currency: string
  subtotal: number
  shippingFee: number
  discount?: number
  total: number
}) {
  return <dl className="order-totals">
    <dt>Subtotal</dt><dd>{money(subtotal, currency)}</dd>
    <dt>Shipping</dt><dd>{money(shippingFee, currency)}</dd>
    {discount !== 0 && <><dt>Discount</dt><dd>{money(-discount, currency)}</dd></>}
    <dt>Total</dt><dd>{money(total, currency)}</dd>
  </dl>
}
