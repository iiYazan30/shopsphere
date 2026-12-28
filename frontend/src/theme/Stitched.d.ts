import type { Art } from './stitch.js'

export function StitchDefs(): React.JSX.Element

export function Stitched(props: {
  art: Art
  label?: string
  cover?: boolean
  className?: string
}): React.JSX.Element
