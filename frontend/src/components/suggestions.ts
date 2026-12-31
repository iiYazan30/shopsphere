import type { Product } from '../api/types'
import { typesOf } from '../photos/photos'
import { sectionPath } from '../wall/sections'

export type Suggestion = {
  name: string
  to: string
  note: string
  category?: string
  photo?: string
  start: number
  end: number
}

function plain(text: string) {
  return text.toLowerCase().replace(/['’]/g, '')
}

export function splitMatch(name: string, text: string) {
  const prefix = plain(text)
  if (!prefix) return
  for (const word of name.matchAll(/[\p{L}\p{N}]+/gu)) {
    const start = word.index
    if (!plain(name.slice(start)).startsWith(prefix)) continue
    // Keep the original apostrophes in the highlighted slice.
    let end = start
    while (plain(name.slice(start, end)).length < prefix.length) end++
    return { start, end }
  }
}

export function localSuggestions(text: string) {
  const products: Suggestion[] = []
  const categories: Suggestion[] = []
  for (const [category, types] of Object.entries(typesOf)) {
    const match = splitMatch(category, text)
    if (match?.start === 0 && !categories.length) {
      categories.push({ name: category, category, to: sectionPath(category), note: 'Category', ...match })
    }
    for (const name of types) {
      const part = splitMatch(name, text)
      if (!part) continue
      const to = `/search?${new URLSearchParams({ q: name, category })}`
      products.push({ name, category, photo: name, to, note: `in ${category}`, ...part })
    }
  }
  products.sort((a, b) => Number(!!a.start) - Number(!!b.start))
  return { products: products.slice(0, 4), categories }
}

export function storeSuggestions(text: string, items: Product[]) {
  const stores: Suggestion[] = []
  for (const { storeName, storeSlug } of items) {
    const to = `/stores/${storeSlug}`
    const part = splitMatch(storeName, text)
    if (part && !stores.some(store => store.to === to)) {
      stores.push({ name: storeName, to, note: 'Store', ...part })
      if (stores.length === 2) break
    }
  }
  return stores
}
