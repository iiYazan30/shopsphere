# Pictures of the shop wall

**Computer-generated, not photographs of a real shop.** Made for this project on 31 December 2026 with the image
generation built into OpenAI Codex. No stock or third-party photographs were used.

**How:** one picture of the whole wall was generated from our description, then each of the four bays was generated again
from an enlarged crop, at twice the detail, and the bays were joined at the oak uprights.

| File | Used for |
|---|---|
| `wall-1774.avif`, `wall-1774.webp` | Whole wall, screens from 900px |
| `wall-3548.avif` | The same for high-density or very wide screens only |
| `bay-1` to `bay-4` | One bay each, screens below 900px |

`frontend/scripts/wall-pictures.mjs` makes these files from the 3548 x 1774 original. The original (15 MB) is not in Git:
it is on Yazan's PC in `%USERPROFILE%\.codex\generated_images\shop-wall-2\wall.png`.
