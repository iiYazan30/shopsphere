# Likely questions

The instructor confirms the video in a live check, and AI use is fine only "if you can explain it". Learn the answers of your own part
first, then read the other two.

## Speaker 1: database design and speed

1. **Can you show the slow ranking from before the indexes, live?** Not on this database, because the indexes exist now. We show
   today's ranking live, and the old plan with `IGNORE INDEX`. To repeat all of it, load the data on another machine and run
   `db/baseline/measure.sh` before `db/migrate.sh`.
2. **Why is `(store_id, created_at, id, status, total)` in this order?** The store is an equality, so it comes first. Then the date
   and id, because pages are sorted by them. Status and total are there so the dashboard need not open the table. Without
   `id`, a page of the biggest store took 1,102 ms; with it 22 ms. ([13-merchant](../evidence/13-merchant/README.md))
3. **Which index did you reject, and why?** `events (product_id, event_type)`: 0.3 s from memory but 48 s from disk, because of 85,000 separate reads
   of the table. The wider one with `session_id` never opens the table. ([06-indexes](../evidence/06-indexes/README.md))
4. **Why is `orders` not partitioned?** It has foreign keys, and MySQL does not allow them on a partitioned table. It is also
   fast enough with its indexes.
5. **Did partitioning make anything worse?** Yes. A lookup without a date opens all 32 partitions, and the workload fell from 576 to 434
   statements a second. We added a date to that one query and got 599. ([07-partitions](../evidence/07-partitions/README.md))

6. **Why do you connect DBeaver as root?** The slowest queries come from `performance_schema`, and no other account here may read that table. The session is read-only, and MySQL
   refuses every change in it. The website never uses root: its account `app` cannot drop a table or delete an order.

## Speaker 2: application and transactions

1. **How do you make sure a merchant sees only their store?** One class, `StoreAccess`, runs before every merchant address and
   checks the store against the tenant in the session. Every query also filters by store. A test attacks every endpoint.
2. **Why 404 and not 403?** 403 would say "this exists, but it is not yours". 404 says nothing.
3. **What if the customer presses "Place order" twice?** The browser sends the same `Idempotency-Key`. The key is saved in the same
   transaction as the order, so the second request gets the first order back. ([11-checkout](../evidence/11-checkout/README.md))
4. **Why lock order and retry, not only retry?** Retry alone still lost 31 of 1,200 orders. Lock order prevents the deadlocks we
   know; retry is for those we did not think of. ([12-deadlocks](../evidence/12-deadlocks/README.md))
5. **What happens when Elasticsearch is down?** Search answers 503, but the catalogue and merchant edits work. Changes wait in
   `search_changes` and are sent when it is back. ([10-search](../evidence/10-search/README.md))

6. **Are these real product photos?** Of 346 pictures, 263 are real photos from a public dataset, Amazon Berkeley Objects, with the licence
   CC BY 4.0 and a credit in the footer. The other 83 are computer-generated, for types the dataset does not have, such as an abaya or
   za'atar. The shop wall is computer-generated too. ([pictures](../frontend/src/photos/README.md))
7. **Is this the exact product I will receive?** No. The course data has only names, so a picture shows the type of product. The
   product page says so under the picture, and says when it is computer-generated.
8. **Where are the pictures stored?** Not in MySQL. They are files of the website, and the type and the id of the product choose one, so a
   product always has the same picture. Products of one type share a few pictures. The schema did not change for them.
9. **Why are there no ratings?** The course data has none, and we did not want to invent them.
10. **What if I make a spelling mistake?** Search still finds it: "lether bag" gives leather bags. Try it on the site.

## Speaker 3: operations

1. **What are RPO and RTO here?** RPO is how much data we can lose: the binary log copy was at most 271 ms behind in our test. RTO is
   how long the repair takes: 494 s, most of it unpacking the full backup. ([18-pitr](../evidence/18-pitr/README.md))
2. **Why not skip only the bad transaction?** The binary log stores whole rows. An order after the mistake writes the product with
   its zero price again, so replaying it would bring the mistake back.
3. **Is the replica a backup?** No. A wrong UPDATE reaches it in seconds. It helps when a server fails; a backup helps when a
   person makes a mistake.
4. **What if the disk of this computer dies?** Then we lose everything, because the backups are on the same disk. A real shop
   keeps them on another machine. This is a limit of our setup.
5. **How do you measure the lag?** Every 0.2 s we ask both servers which GTIDs they have. The lag is the time since the first server had no more
   than the replica has now. The peak came from one transaction with 100,000 rows. ([20-replication](../evidence/20-replication/README.md))
