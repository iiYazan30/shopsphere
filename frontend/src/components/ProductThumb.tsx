import { photoOf, photoUrl } from '../photos/photos'

export function ProductThumb({ id, title }: { id: number; title: string }) {
  const photo = photoOf({ id, title })
  return <span className="order-thumb">
    {photo && <img src={photoUrl(photo)} alt="" width={64} height={64} loading="lazy" decoding="async" />}
  </span>
}
