import { useId, useMemo } from 'react'
import { Stitched } from '../theme/Stitched.jsx'
import { storePattern } from '../theme/stitch.js'

type StoreBandProps = {
  store: { id: number; name: string }
  productCount: number
  productsHref: string
}

export function StoreBand({ store, productCount, productsHref }: StoreBandProps) {
  const { id, name } = store
  const nameId = useId()
  const art = useMemo(() => storePattern(id), [id])

  return (
    <section className="band-dark store-band" aria-labelledby={nameId}>
      <div className="store-band-copy">
        <h1 className="store-name" id={nameId}>{name}</h1>
        <p>{productCount} {productCount === 1 ? 'product' : 'products'}</p>
        <a className="button button-outline" href={productsHref}>Browse products</a>
      </div>
      <Stitched art={art} cover className="store-band-art" />
    </section>
  )
}
