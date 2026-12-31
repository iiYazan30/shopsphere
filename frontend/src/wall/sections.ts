// All rectangles are [left, top, right, bottom] in the 1774 x 887 wall picture.
// zone: click area. label: centre of the shelf tag. items: where each product is, for the category page.
export const wall = { width: 1774, height: 887 }
export type Rect = [number, number, number, number]
type Shelf = {
  slug: string
  name: string
  zone: Rect
  label: [number, number]
  items: Record<string, Rect>
}

export const bays: { crop: Rect; sections: Shelf[] }[] = [
  { crop: [20, 40, 460, 843], sections: [
    { slug: 'apparel', name: 'Apparel', zone: [47, 52, 442, 676], label: [245, 92], items: { Hoodie: [52, 155, 186, 462], Abaya: [165, 155, 330, 682], Scarf: [322, 155, 425, 520] } },
    { slug: 'footwear', name: 'Footwear', zone: [47, 676, 442, 824], label: [245, 803], items: { Sneakers: [80, 690, 230, 782], Boots: [250, 670, 400, 782] } },
  ] },
  { crop: [440, 40, 905, 843], sections: [
    { slug: 'books', name: 'Books', zone: [459, 52, 885, 236], label: [672, 230], items: { Novel: [612, 100, 728, 215], Notebook: [735, 165, 865, 215], Hardbacks: [455, 90, 590, 215] } },
    { slug: 'jewelry', name: 'Jewelry', zone: [459, 236, 885, 391], label: [620, 385], items: { Necklace: [520, 235, 640, 370], Ring: [662, 292, 735, 370] } },
    { slug: 'electronics', name: 'Electronics', zone: [459, 391, 706, 632], label: [566, 590], items: { Speaker: [478, 480, 560, 580], Earbuds: [553, 518, 612, 578], 'Smart watch': [616, 485, 682, 580] } },
    { slug: 'beauty', name: 'Beauty', zone: [706, 391, 885, 632], label: [785, 590], items: { Perfume: [732, 490, 790, 575], Lipstick: [790, 505, 830, 575], 'Hand cream': [820, 498, 860, 575] } },
  ] },
  { crop: [883, 40, 1337, 843], sections: [
    { slug: 'grocery', name: 'Grocery', zone: [902, 52, 1318, 223], label: [1110, 217], items: { 'Olive oil': [945, 68, 1035, 202], Zaatar: [1035, 135, 1165, 202], Honey: [1175, 105, 1270, 202], Fruit: [1125, 135, 1195, 202] } },
    { slug: 'garden', name: 'Garden', zone: [902, 223, 1318, 420], label: [1140, 413], items: { Planter: [945, 262, 1110, 400], 'Watering can': [1125, 300, 1270, 400] } },
    { slug: 'home', name: 'Home', zone: [902, 420, 1318, 824], label: [1110, 587], items: { Lamp: [930, 408, 1065, 572], Vase: [1090, 452, 1178, 572], Mug: [1192, 505, 1270, 572], Rug: [1195, 592, 1305, 822] } },
  ] },
  { crop: [1316, 40, 1774, 843], sections: [
    { slug: 'sports', name: 'Sports', zone: [1335, 52, 1740, 234], label: [1535, 227], items: { Football: [1342, 122, 1440, 214], Dumbbells: [1433, 150, 1588, 214], 'Yoga mat': [1582, 135, 1748, 214] } },
    { slug: 'toys', name: 'Toys', zone: [1335, 234, 1740, 413], label: [1535, 407], items: { 'Plush bear': [1345, 262, 1485, 392], Blocks: [1485, 292, 1602, 392], Kite: [1600, 240, 1735, 392] } },
    { slug: 'baby', name: 'Baby', zone: [1335, 413, 1740, 824], label: [1535, 806], items: { Stroller: [1348, 450, 1618, 795], Onesie: [1598, 435, 1742, 672] } },
  ] },
]

export const sections = bays.flatMap(({ crop, sections }, bay) =>
  sections.map(section => ({ ...section, bay, crop })))

export type Section = typeof sections[number]

export function sectionPath(name: string) {
  return `/products?category=${encodeURIComponent(name)}`
}

const alphabetical = [...sections].sort((a, b) => a.name.localeCompare(b.name))

export function findOnWall(text: string): { section: Section; item?: string } | null {
  const words = text.trim().toLowerCase()
  if (words.length < 2) return null
  const category = alphabetical.find(section => section.name.toLowerCase().startsWith(words))
  if (category) return { section: category }

  const plain = words.replace(/['’]/g, '')
  for (const section of alphabetical) {
    const item = Object.keys(section.items).find(name => {
      const lower = name.toLowerCase()
      return lower.startsWith(plain) || lower.split(' ').some(word => word.startsWith(words))
    })
    if (item) return { section, item }
  }
  return null
}
