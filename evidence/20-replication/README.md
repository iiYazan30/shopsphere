# Step 20: the second server is a live replica

29 December 2026. `bash replication/demo.sh` replays everything below in about 4 minutes ([output](demo.txt)). How to use
the scripts, and how to change between replica and restore target: [replication/README.md](../../replication/README.md).

**Result: all 13 tables are identical on both servers, and under a heavy load the replica was at most 12.2 s behind.**

![Lag before, during and after the load](lag.svg)

| Lag | Measured |
|---|--:|
| Before the load | 0 |
| During it: median, 95th percentile | 2.4 s, 9.8 s |
| **Peak** | **12.2 s**, 592 transactions waiting at most |
| **Caught up after the last write** | **10.7 s** |

The load: four customers ordering without a pause (2,645 orders in 40 s), and after 12 s one transaction that changes
100,000 prices. It ran in the throwaway database `shopdb_test`, with the checkout's SQL. `shopdb_full` was only read.

| Check | Result |
|---|---|
| Continue from the state step 18 left, without a new restore | 1,823 transactions, among them the price mistake and its repair, fetched in 42 s ([output](catch-up.txt)) |
| Both threads run without errors | In all 301 samples |
| Stopped, written to the first server, started | It went on by itself, and the missed change arrived |
| A write on the replica, as root | `ERROR 1290 (HY000) ... running with the --super-read-only option so it cannot execute this statement` |
| `CHECKSUM TABLE` with writes stopped | Same transactions, all 13 tables equal |
| Restore still works | `restore.sh --until` turned the replica into a restore target, exact to the transaction, in 447 s. `setup.sh` made it a replica again, caught up in 6 s ([output](restore-and-back.txt)) |

The comparison fails, as it must, when the second server is off and when one row differs. `setup.sh` refused a second
server with a gap in its transactions, which is what `restore.sh --skip` leaves
([output](refusals.txt)).

## What the chart shows

- **The big transaction makes the lag.** The replica gets it only after it is committed, and then has to do the same work
  again. The orders behind it wait, because the replica commits in the same order as the first server.
- **Orders alone already made it 2.5 s late** after 12 s, and it was still growing. The two servers share one disk here
  and both save every commit to it. A server of its own would do better; this was not measured.
- **How lag is measured:** every 0.2 s (the longest gap was 1 s) both servers say which transactions they have. The lag is
  the time since the first server last had no more than the replica has now. MySQL's own `Seconds_Behind_Source` peaked
  at 17 s, during the big transaction; we think that is because it counts from when the `UPDATE` began, not from its commit.

## What a stale read would mean for the shop

The shop reads only from the first server. If it read from the replica, then for up to 12 s in this test:

- a customer could order, open "my orders" and not find the order;
- a page could show an old price or a product that is sold out. Checkout would still be right, because it locks and
  reads the first server;
- a merchant could save a price and see the old one.

Dashboards and platform reports would be fine: nobody notices 12 s in a 30-day total.

## Limits

- **Asynchronous:** the first server does not wait for the replica. If it is lost, the last seconds may be missing here.
- **Same PC, same disk:** this shows how replication works. It does not protect against losing the machine.
- Nothing takes over by itself when the first server fails.
- One measured run. An earlier one was thrown away: its sampler missed the signal to stop and ran until the PC slept.

Codex wrote the sampler and the chart, from [this prompt](../../replication/codex-prompt.md); its run was cut off before
the tests, so Claude wrote those, reviewed the code and corrected one wrong assumption in it (MySQL 8.4.13 answers
`SHOW REPLICA STATUS` with 60 columns, not 57).
