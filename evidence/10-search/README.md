# Step 10: search in Elasticsearch, kept in step with MySQL

29 December 2026. The search code and page were written by Codex from a specification, then reviewed and corrected by
Claude; the queue in the database and the server setup are Claude's.

How it works: triggers write each product or store change into `search_changes`, in the same transaction as the change.
Every second a worker reads those rows, copies the products as they are now to Elasticsearch, and only then deletes the
rows. Elasticsearch finds the products; their price, stock and visibility are read from MySQL.

`bash backend/search-check.sh` on the full data, 57,078 products in the index ([output](search-check.txt)):

| Check | Result |
|---|---|
| Nine kinds of search, 10 runs each: words, a typo, the beginning of a word, all filters, price order, page 6 | slowest 106 ms, medians 28 to 46 ms (limit 2 s) |
| A merchant renames a product | search finds the new name after 0.4 s (0.6 s in the run before) |
| Elasticsearch stopped | the merchant can still edit, search answers 503, the catalogue works |
| Elasticsearch healthy again | the edit made meanwhile is found 0.3 s later |

`bash backend/test.sh`: 141 tests pass, 11 of them about search (two workers at once, a rebuild during a change, a failed
send, an open transaction). `npm test`: 70 pass. The page was opened at 1280 and 390 px ([wide](results.png),
[phone](phone.png)): no sideways scroll and every link and button at least 44 px high.

Corrected in review: a search route that had slipped into the merchant pages; half-built indexes left behind by a failed
build; one open merchant transaction holding up every other change.

Good to know: price filters and price order need a currency, because the market has ten. On a phone the filters fill most
of the first screen.
