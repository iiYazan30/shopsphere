import { useMemo } from 'react'
import { Stitched } from '../theme/Stitched.jsx'
import { productThumb } from '../theme/stitch.js'

export function ProductThumb({ id, title, category = '' }: { id: number; title: string; category?: string }) {
  const art = useMemo(() => productThumb({ id, title, category }), [id, title, category])
  return <Stitched art={art} className="order-thumb" />
}
