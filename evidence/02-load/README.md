# Step 2: the full dataset

Commands are in [db/README.md](../../db/README.md). Generated in 562 s, loaded in 1316 s on 28 December 2026.

- `MANIFEST.json`: what the generator wrote. `verify.txt`: what MySQL holds. All eight row counts match.
- Orders run from 2024-12-15 to 2026-12-26, which is the original range plus 105 days. Saturday, Friday
  and Sunday are still the busiest days.
- The tables take 7.9 GB, less than the 17 GB estimated in the plan.
