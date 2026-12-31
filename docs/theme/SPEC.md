# ShopSphere theme: the shop wall

Yazan approved it on 31 Dec 2026: [preview](https://claude.ai/artifact/DRk7d43weuanJbhyEWUg5n). It replaces the
embroidery theme of 28 Dec, because the stitched pictures did not show what is sold. Where this file and the preview
differ, this file wins. The interface is in English, left to right, like the course data.

**The idea:** the front page is one fitted oak shop wall. Each of its 12 shelves is a category, and opens it. The pages
behind it show the products standing on the same oak shelves.

## State

| Part | Look |
|---|---|
| Home page, header, footer, "All categories", colours, fonts, buttons, fields | New |
| Category, search, product, store page and store list | New: shelves with product photos |
| Cart, orders, merchant pages | Product photos as thumbnails. Layout as before, in the new colours and fonts |
| Checkout, sign-in, admin | Layout as before, in the new colours and fonts |

The embroidery drawings are gone from the site.

## Files

All in `frontend/src/`.

| File | Use |
|---|---|
| `theme/theme.css` | Colours, type, buttons, fields, header, footer, dialog, and the pages. Imported once |
| `wall/sections.ts` | The 12 sections: name, click area, label and where each product is in the picture. `sectionPath(name)` is the one place that knows a category's address |
| `wall/ShopWall.tsx`, `wall/wall.css` | The wall: shelves, lights, and the camera that moves into a shelf |
| `wall/images/` | The pictures, and [where they come from](../../frontend/src/wall/images/README.md) |
| `components/SiteHeader.tsx`, `components/CategoryDialog.tsx` | Header and "All categories", on every page |
| `theme/shelves.css` | Shelves, product cards, and the pages behind the wall |
| `photos/photos.ts` | The 69 product types by category, and `photoOf(product)`: the one place that picks a photo |
| `photos/` (data), `public/photos/` (pictures) | [Where they come from, and how to rebuild them](../../frontend/src/photos/README.md) |
| `components/ProductPhoto.tsx`, `ProductCard.tsx`, `SectionShelf.tsx` | One product on a shelf, a product to buy, a small shelf of types |

## Rules of the look

1. Ivory pages, warm brown text, dark brown bands. Plaster (`--linen-cloth`) is the ground behind product pictures.
2. Square corners, no gradients on controls, no shadows except the small one under a shelf label. Separate things with
   space first, then a thin line.
3. Madder red means brand, link or problem. It is never a plain decoration inside a page's content.
4. `Marcellus` is for the logo, headings, shelf labels and large figures, at regular weight. Everything else is `Work Sans`.
5. Wrap a currency sign beside a large figure in `.currency`. Prices use the store's own `currency` column.
6. Text: 16px body, 14px the smallest. Contrast on paper: ink 15.2, muted 6.3, madder 6.3; on ink, `--on-dark` 12.4.
7. **The wall and some product pictures are computer-generated.** Never present them as photos of a real shop or of a
   store's real goods. The other product photos are real, from a public dataset, but show the type of product, not the item.

## Header

Logo, search, "All categories", then Stores, the account links and the cart. Below 900px the links are the first row and
scroll away; logo, "All categories" and search stay on screen. Merchants see no product search. Enter submits the search.

## The wall

- A shelf lights up on hover, focus, or when the typed word is on it. The rest of the wall gets darker.
- Opening a shelf moves the camera into it (0.6 s), then the category page opens. Back returns to the same shelf.
- Below 900px the four bays stand under each other, each with its own picture. Bays that are out of view load later.
- Reduced motion: no camera, no greeting lights, no fades.
- The shelves are ordinary links: they work with the keyboard, in a new tab, and for a screen reader.

## Product shelves

- A product always has the same photo: `photos[id % count]` of its type. The type is the end of its title. Reordering or
  adding photos changes the picks, so do it once, not little by little.
- Photos stand on the board, on white, and the plaster shows through them. Every place keeps its size before the photo loads.
- A card shows photo, price, "+", name, store and stock, in this order. The whole card opens the product.
- There is no rating: the course data has none, so the pages show none.
- The product page says under the photo that it shows the type of product, and when it is computer-generated.
- The footer credits the photos on every page. The licence requires it.

## States to build

- Loading: empty shelves or plaster blocks that keep the place of the content, no spinner.
- Empty: one sentence and one button.
- Error: one sentence in ink saying what failed, and "Try again". Do not rely on red alone.

## Done when

- No sideways scroll at 360px; only tables, the category names and the small shelf of types scroll, inside their own box.
- Every control is at least 44px high and shows its focus ring.
- The home page is usable in under 1 second on the full data.
- `node evidence/24-shop-wall/check.mjs` passes ([how](../../evidence/24-shop-wall/README.md)), and so does
  `node evidence/25-product-shelves/check.mjs` ([how](../../evidence/25-product-shelves/README.md)).
