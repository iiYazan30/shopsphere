import photos from './photos.json'

export type Photo = { name: string; drop: number; foot: number[]; generated?: boolean }
type Named = { id: number; title: string }

const types: Record<string, Photo[]> = photos
// Longest first, so that "Cotton Baby Blanket" is a Baby Blanket and not a Blanket.
const typeNames = Object.keys(types).sort((a, b) => b.length - a.length)

/** The 69 product types of the course data, in the order of the shelves inside each category. */
export const typesOf: Record<string, string[]> = {
  Apparel: ['T-Shirt', 'Hoodie', 'Jacket', 'Jeans', 'Dress', 'Abaya', 'Scarf', 'Socks'],
  Baby: ['Stroller', 'Onesie', 'Bib Set', 'Rattle', 'Baby Blanket'],
  Beauty: ['Perfume', 'Lipstick', 'Serum', 'Moisturizer', 'Hair Oil', 'Face Mask'],
  Books: ['Novel', 'Cookbook', 'Notebook', 'Planner', 'Sketchbook'],
  Electronics: ['Speaker', 'Earbuds', 'Smart Watch', 'Power Bank', 'Phone Case', 'Charger'],
  Footwear: ['Sneakers', 'Boots', 'Running Shoes', 'Loafers', 'Sandals', 'Slippers'],
  Garden: ['Watering Can', 'Planter', 'Seeds Pack', 'Garden Gloves'],
  Grocery: ['Olive Oil', "Za'atar", 'Honey', 'Dates', 'Tea', 'Coffee Beans', 'Halva'],
  Home: ['Lamp', 'Vase', 'Mug', 'Cushion', 'Blanket', 'Candle', 'Rug'],
  Jewelry: ['Necklace', 'Ring', 'Earrings', 'Bracelet', 'Watch'],
  Sports: ['Football', 'Dumbbells', 'Yoga Mat', 'Water Bottle', 'Gym Bag'],
  Toys: ['Plush Bear', 'Building Blocks', 'Kite', 'Puzzle', 'Board Game'],
}

export function typeOf(title: string) {
  return typeNames.find(name => title === name || title.endsWith(` ${name}`))
}

/** A photo of the product's type. The same product always gets the same one. */
export function photoOf({ id, title }: Named): Photo | undefined {
  const type = typeOf(title)
  return type ? types[type][id % types[type].length] : undefined
}

export function firstPhoto(type: string): Photo | undefined {
  return types[type]?.[0]
}

export function photoUrl({ name }: Photo, size: 'card' | 'large' = 'card') {
  return `/photos/${size}/${name}.webp`
}
