export type Art = {
  width: number
  height: number
  paths: { color: string; d: string }[]
}

export type StitchProduct = { id: number; title: string; category: string }

export function productTile(product: StitchProduct): Art
export function productThumb(product: StitchProduct): Art
export function productTileBorder(id: number): Art
export function storePattern(id: number): Art
export function footerBand(): Art
