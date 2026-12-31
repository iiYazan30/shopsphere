import type { CSSProperties } from 'react'
import { photoUrl, type Photo } from '../photos/photos'

/** One product standing on an oak shelf. Shelves side by side join into one long board. */
export function ProductPhoto({ photo, large = false, alt = '' }: { photo?: Photo; large?: boolean; alt?: string }) {
  if (!photo) return <span className="shelf"><span className="shelf-space shelf-note">No photo</span></span>
  const size = large ? 900 : 440
  const place = { '--drop': `${photo.drop}%`, '--foot': `${photo.foot[0]}%`, '--foot-width': `${photo.foot[1]}%` } as CSSProperties
  return (
    <span className="shelf" style={place}>
      <span className="shelf-space">
        <img src={photoUrl(photo, large ? 'large' : 'card')} alt={alt} width={size} height={size}
          loading={large ? 'eager' : 'lazy'} decoding="async" />
      </span>
    </span>
  )
}
