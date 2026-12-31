# ShopSphere theme: the shop wall

Yazan approved it on 31 Dec 2026: [preview](https://claude.ai/artifact/DRk7d43weuanJbhyEWUg5n). It replaces the
embroidery theme of 28 Dec, because the stitched pictures did not show what is sold. Where this file and the preview
differ, this file wins. The interface is in English, left to right, like the course data.

**The idea:** the front page is one fitted oak shop wall. Each of its 12 shelves is a category, and opens it. The pages
behind it show the products standing on the same oak shelves.

## State

| Part | Look |
|---|---|
| Home page, header, footer, colours, fonts, buttons, fields | New |
| Category, search, product, store page and store list | New: shelves with product photos |
| Cart, checkout, orders, sign-in, merchant and admin pages | New in step 26: panels on the oak-grain ground; on a phone a table row is a card |
| Search suggestions, dropdowns, filters, buttons, states of every control | New in step 26: [Controls](#controls) |

The embroidery drawings are gone from the site.

## Files

All in `frontend/src/`.

| File | Use |
|---|---|
| `theme/theme.css` | Colours, type, ground, header, footer, dialog, and the pages. Imported once |
| `theme/controls.css` | Every control and its states: buttons, fields, dropdowns, suggestions, chips, stepper, cart notice |
| `theme/grain.svg`, `grain-dark.svg` | The oak grain, 7 KB each when compressed. Drawn by `frontend/scripts/grain.mjs` |
| `components/SearchBox.tsx`, `suggestions.ts` | The search box and what it suggests |
| `components/QuantityStepper.tsx`, `CartNotice.tsx` | Quantity, and "Added to your cart" |
| `wall/sections.ts` | The 12 sections: name, click area, label and where each product is in the picture. `sectionPath(name)` is the one place that knows a category's address |
| `wall/ShopWall.tsx`, `wall/wall.css` | The wall: shelves, lights, and the camera that moves into a shelf |
| `wall/images/` | The pictures, and [where they come from](../../frontend/src/wall/images/README.md) |
| `components/SiteHeader.tsx` | The header, on every page |
| `theme/shelves.css` | Shelves, product cards, and the pages behind the wall |
| `photos/photos.ts` | The 69 product types by category, and `photoOf(product)`: the one place that picks a photo |
| `photos/` (data), `public/photos/` (pictures) | [Where they come from, and how to rebuild them](../../frontend/src/photos/README.md) |
| `components/ProductPhoto.tsx`, `ProductCard.tsx`, `SectionShelf.tsx` | One product on a shelf, a product to buy, a small shelf of types |

## Rules of the look

1. Ivory pages, warm brown text, dark brown bands. Plaster (`--linen-cloth`) is the ground behind product pictures.
2. Shelves and pictures of shelves are square, like the wall. Controls have a 6px corner, panels 10px, chips and the
   search box are round. Only things that float (lists, notice, dialog) and panels have a shadow. Separate with space first,
   then a thin line.
3. Madder red means brand, link or problem. It is never a plain decoration inside a page's content.
4. `Marcellus` is for the logo, headings, shelf labels and large figures, at regular weight. Everything else is `Work Sans`.
5. Wrap a currency sign beside a large figure in `.currency`. Prices use the store's own `currency` column.
6. Text: 16px body, 14px the smallest. Contrast on paper: ink 15.2, muted 6.3, madder 6.3; on the
   darkest grain line, muted and madder 4.9.
7. **The wall and some product pictures are computer-generated.** Never present them as photos of a real shop or of a
   store's real goods. The other product photos are real, from a public dataset, but show the type of product, not the item.

8. **The ground** is a slow cream gradient with thin oak-grain lines at 15%, and the dark bands carry the same grain. It
   is always behind the content: text blocks, forms and tables stand on a plain panel, products on their lit shelf.
   Chosen over plaster and brass panel lines on the same page ([pictures](../../evidence/26-polish/README.md)).
9. Brass is decoration only: the short rail under a title and the edge of a dark band. It is too light for text.

## Header

Logo, search, "Shop wall", "All products", "All stores", then the account links and the cart. The same for every role, except
that merchants see no product search. The account's name is not shown. Enter submits the search.

- The link of the current page is marked. "All products" stays marked in a category and on a product, "All stores" in a store.
- Below 1300px the three shop links put the icon above the word. Below 1000px logo, account and cart are the first row and
  scroll away; the shop links and search stay on screen.
- **The way back to the wall** is on every page: "Shop wall" with a house icon, and the logo. It is never called only
  "Home", because Home is also a category.
- **Categories** are reached from the wall, from the shelf on "All products", and from the row of names on a category's page.
  The row scrolls to the open category. With a mouse and a window under 1000px it breaks into lines, because a mouse cannot swipe.

## Controls

| Control | How it looks and behaves |
|---|---|
| Main button | Dark walnut. One per panel: Add to cart, Checkout, Sign in |
| Second button, quiet button | Outlined on paper; underlined text for small actions such as Remove. Red outline only for a harmful action |
| States of a button | Hover lighter, press 1px down, focus a dark ring with a light gap, disabled plaster-coloured, sending with a turning ring and a word ("Adding…") |
| Add to cart | "Adding…", then green with a tick for 1.6 s. The notice stays until it is closed, Escape, or the next page. "+" on a card keeps the quantity in a small badge |
| Suggestions | From the first letter: up to 4 product types with a photo, 1 category, 2 stores, then "Search all products" with the count. The part still to type is bold. The page behind gets darker |
| Dropdown | The browser's own `<select>`. Chrome and Edge draw our list (44px rows, tick on the choice); Safari and Firefox show their own list under the same closed field |
| Unavailable choice | Greyed out, with the reason beside it: price sorting needs one currency |
| Filters | Each one is a chip above the results that removes it, and "Clear all". On a phone the panel ends with "Show 620 results" |
| Movement | 100 to 250 ms, ease-out, only colour, opacity and a few pixels. None with reduced motion |

### Why: rules for online shops

"Tested" means the source watched real shoppers. The rest is expert advice, a standard, or a common convention.

| Rule | Basis |
|---|---|
| At most 10 suggestions on a computer and 4 to 8 on a phone; make the untyped part stand out; mark other kinds of suggestion; no scrollbar in the list | [Baymard, autocomplete](https://baymard.com/blog/autocomplete-design). Tested |
| Show the filters in use above the results, not only their number | [Baymard, applied filters](https://baymard.com/blog/how-to-design-applied-filters). Tested |
| Say "added" with picture, name, price and quantity, and do not let it fade away by itself | [Nielsen Norman Group, cart feedback](https://www.nngroup.com/articles/cart-feedback/). Tested |
| Search on a phone needs a visible search button | [Baymard, buttons](https://baymard.com/learn/button-design). Tested |
| Every button shows hover, press, focus, disabled and loading; focus not by colour alone | [Nielsen Norman Group, button states](https://www.nngroup.com/articles/button-states-communicate-interaction/). Advice |
| Grey out an unavailable choice instead of hiding it | [Nielsen Norman Group, dropdowns](https://www.nngroup.com/articles/drop-down-menus/). Advice |
| Short movement: about 100 ms for feedback, up to 400 for something that enters | [Nielsen Norman Group, animation](https://www.nngroup.com/articles/animation-duration/). Advice |
| Arrow keys, Enter and Escape in the suggestions | [W3C combobox example](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/). Example, not a law |
| Text contrast 4.5:1, control borders 3:1, targets at least 24px | [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Standard. We use 44px high, the AAA size |

Not used on purpose: countdowns, "only 2 left", ratings, struck-out prices. The data has none of them, so they would be false.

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
- Empty: an empty lit shelf, one sentence and a button that leads on.
- Error: one sentence in ink saying what failed, and "Try again". Do not rely on red alone.

## Done when

- No sideways scroll at 360px; only tables, the category names and the small shelf of types scroll, inside their own box.
- Every control is at least 44px high and shows its focus ring.
- The home page is usable in under 1 second on the full data.
- `node evidence/24-shop-wall/check.mjs` passes ([how](../../evidence/24-shop-wall/README.md)), and so does
  `node evidence/25-product-shelves/check.mjs` ([how](../../evidence/25-product-shelves/README.md)) and
  `node evidence/26-polish/check.mjs` ([how](../../evidence/26-polish/README.md)).
