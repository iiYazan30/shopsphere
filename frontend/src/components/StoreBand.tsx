import { useId, useMemo } from 'react'
import { Link } from 'react-router'
import { Stitched } from '../theme/Stitched.jsx'
import { storePattern } from '../theme/stitch.js'

type StoreBandProps = {
  store: { id: number; name: string }
  description?: string
  productsHref: string
}

export function StoreBand({ store, description, productsHref }: StoreBandProps) {
  const { id, name } = store
  const nameId = useId()
  const art = useMemo(() => storePattern(id), [id])

  return (
    <section className="band-dark store-band" aria-labelledby={nameId}>
      <div className="store-band-copy">
        <h1 className="store-name" id={nameId}>{name}</h1>
        {description && <p>{description}</p>}
        {productsHref.startsWith('#')
          ? <a className="button button-outline" href={productsHref}>Browse products</a>
          : <Link className="button button-outline" to={productsHref}>Browse products</Link>}
      </div>
      <Stitched art={art} cover className="store-band-art" />
    </section>
  )
}
