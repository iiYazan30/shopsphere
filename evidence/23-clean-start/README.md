# Step 23: the README followed from nothing

29 December 2026. A fresh clone of commit `b93fd86` from GitHub, on Yazan's PC, in a separate Compose project with its own
ports and empty volumes. Both were removed afterwards.

| README step | Result |
|---|---|
| 1. Passwords | All 14 filled by the command |
| 2. Servers and search account | Healthy after 54 s |
| 3. Data, at `--scale 0.01`: 60,000 orders, 440,000 events | Generated in 6 s, loaded in 6 s |
| 4. `bash db/migrate.sh` | All migrations to V22 in 85 s |
| 4. The remaining services | Up after 28 s. `backup-scheduler` found no full backup and took one at once: 5 s, 75 MB |
| 5. Backend and pages | Backend ready in about 8 s, four demo accounts made, search returned results |
| One order in the browser: search, sign in, cart, checkout | Order 60001, paid, no page error and no 5xx |
| `bash backend/test.sh` | 142 passed, 65 s |
| `bash db/test-migrations.sh` | 23 checks passed, 36 s ([output](test-migrations.txt)) |
| `npm test`, `npm run build` | 73 passed, build done |

**Not the same as a new computer.** Docker, its base images, the JDK, Maven, Node and their download caches were already
there, so the times leave out downloads. To fit beside the running shop, MySQL had a 256 MB buffer pool and
Elasticsearch a 512 MB heap.

**Not run here:** the README's own small size (`--scale 0.05`), the full size (loaded in [step 2](../02-load/README.md)),
Kibana, the replica, and any system other than Windows.
