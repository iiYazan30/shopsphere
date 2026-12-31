# Product pictures

346 pictures for the 69 product types, each in two sizes in `frontend/public/photos/`: `card` (440 px) and `large` (900 px).
`photos.ts` picks one from the product's type and id, so a product always has the same picture.

| Kind | Pictures | Source |
|---|--:|---|
| Real photos | 263 | Amazon Berkeley Objects dataset, CC BY 4.0. Credit and changes: [README](../../../README.md#pictures) |
| Computer-generated | 83 | Made for this project on 31 December 2026 with the image generation built into OpenAI Codex |

**Generated, all pictures of the type:** T-Shirt, Hoodie, Jeans, Dress, Abaya, Serum, Moisturizer, Perfume, Hair Oil,
Face Mask, Coffee Beans, Za'atar, Halva, Football, Puzzle, Kite, Novel, Cookbook, Stroller, Seeds Pack.
**Dates:** 3 generated and 1 real. The dataset has no fitting photo of these types, or too few.

| File | Use |
|---|---|
| `manifest.json` | Source, licence and changes of every picture. `"generated": true` marks the generated ones |
| `photos.json` | What the pages load: file names, and where each product touches the shelf. Made from the manifest |
| `board.webp` | The oak board, cut from the shop wall picture |

`frontend/scripts/product-photos.mjs` builds all of these; its first lines say how to run it. The generated originals are not
in Git: they are on Yazan's PC in `%USERPROFILE%\.codex\generated_images\product-photos\`.
