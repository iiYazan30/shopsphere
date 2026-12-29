# Step 14: browsing, product and account pages

29 December 2026. Written by Codex from a specification and `docs/theme/SPEC.md`; reviewed and corrected by Claude.

The pictures are the built site on the real API and the full data: `home`, `products`, `stores`, `store` (the biggest),
`product`, and `phone` (an earlier shot of six pages at 390 px, before the store pictures got their black ground).

Checked in a real browser at 1280, 390 and 320 px: no sideways scroll, every control at least 44 px high, no console
errors, and a clear page for an unknown address or product. `npm test`: 30 tests pass.

- Sorting by price exists inside a store only. The whole market has ten currencies, so comparing the numbers would be
  wrong.
- The search box comes back with the search page, after step 10.
