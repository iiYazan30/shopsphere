import { firstPhoto, photoOf, photoUrl, type Photo } from '../photos/photos'

function Thumb({ photo }: { photo?: Photo }) {
  return <span className="order-thumb">
    {photo && <img src={photoUrl(photo)} alt="" width={64} height={64} loading="lazy" decoding="async" />}
  </span>
}

export function ProductThumb({ id, title }: { id: number; title: string }) {
  return <Thumb photo={photoOf({ id, title })} />
}

/** One product that stands for its whole type or category. */
export function TypeThumb({ type }: { type: string }) {
  return <Thumb photo={firstPhoto(type)} />
}
