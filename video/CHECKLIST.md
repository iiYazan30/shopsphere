# Setup checklist

Git Bash, repository folder.

**The day before**
- [ ] Close other programs. No sleep: plug the PC in, sleep "Never".
- [ ] `cd backend && mvn -q -DskipTests package` and `cd frontend && npm install && npm run build`.
      Build again after any change to the pages: a copy from before the evening of 31 December shows the old header.
- [ ] **DBeaver**: installed and set up with [the guide](dbeaver/README.md): three connections, the main one read-only, F7 tried, large font.
- [ ] One full rehearsal. Try the saving in scene 3, every DBeaver step, and time scenes 2 and 10.
- [ ] **Do not record across 21:00.** A backup starts then, every day, and on Friday the big one. Rehearse and record well before or after it.
- [ ] **Free space on C:** `df -h /c` **before the rehearsal and again before the recording**. Have about 20 GB: a full backup is
      refused below about 12.5 GB, and each restore (scene 12) can take about 5 GB that do not come back.
- [ ] **Record in Chrome**, with two profiles: customer signed in, cart empty; merchant 1 signed out. Window at least 1440 wide, zoom 100%,
      Network panel at the bottom on **Fetch/XHR**, `allow pasting` done.
- [ ] The header shows no account name. Customer: **My orders** and the cart. Merchant: **My stores**. Signed out: **Sign in**.
- [ ] Git Bash at least 170 columns wide. Notifications off. `.env` closed.

**Block A: scenes 1 to 10**, speaker 1 Mohammed and speaker 2 Yazan (backend on; Kibana and `mysql2` off)
- [ ] `docker compose up -d --wait`, then **`docker compose stop backup-scheduler`**, so no backup starts while you record or measure.
- [ ] `docker compose --profile monitoring stop kibana collector` and `docker compose --profile second stop mysql2`
- [ ] Terminal 2: `cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo`
- [ ] Terminal 3, the pages from the **built copy**: stop `npm run dev` first (Ctrl+C), then
      `cd frontend && npx vite preview --port 5173 --strictPort`. "Port 5173 is already in use" means the old one still runs.
- [ ] For scene 7, about a minute: `DATED=1 DURATION=60 bash db/baseline/measure.sh data/video/workload`.
      Do not restart MySQL before scene 7 is recorded.
- [ ] DBeaver: connect **main**, open `1-database.sql` and `2-application.sql`, run statement 0 in each.
- [ ] Warm up, off camera: the row count of scene 1 once (33 s the first time, 6 s later), a few pages, and one order.
- [ ] After scene **5**: product 1 gets its title (`Travel Steel Seeds Pack`) back, and **Take away** 5, so its stock is 0 again.
- [ ] Before every new take of scene 2: empty cart.
- [ ] After scene 10, if you stopped before the second test: `bash db/test-db.sh drop`. DBeaver: disconnect **test**.

**Block B: scenes 11 to 13**, speaker 3 Emad (backend and Kibana off)
- [ ] Ctrl+C in terminal 2.
- [ ] `docker compose up -d backup-scheduler`. If it missed 21:00, it starts a backup at once: wait for `DONE`. Then a fresh backup, so the restore is short:
      `bash backup/backup.sh full`, then `bash backup/backup.sh daily` (2 to 3 minutes together).
- [ ] Record scene 11. Then `docker compose stop backup-scheduler`.
- [ ] DBeaver: connect **main**, open `3-operations.sql`, run statement 0. Disconnect **replica**, because the script empties that server.
- [ ] Record scene 12 (about 10 minutes). It empties `mysql2` and stops it at the end.
- [ ] `bash replication/setup.sh` makes `mysql2` a replica again. Connect **replica** in DBeaver and open `3-replica.sql`. Then record scene 13 (about 4 minutes).

**Block C: scenes 14 and 15**, speaker 3 Emad (backend and Kibana on, `mysql2` off)
- [ ] `docker compose --profile second stop mysql2`. Kibana and `mysql2` do not fit in memory together.
- [ ] Start the backend again as in block A, then `bash monitoring/setup.sh`
- [ ] Sign in at <http://127.0.0.1:5601> as `elastic`, off camera. **Dashboards → ShopSphere health**.
- [ ] Terminal 4, just before recording: `node monitoring/load.mjs --seconds 180 --workers 4`

**Afterwards**
- [ ] `docker compose --profile monitoring stop collector kibana`
- [ ] **`docker compose up -d backup-scheduler`**, then `bash backup/backup.sh status`: the backups are on again.
- [ ] Watch the whole video once: under 15:00, no password visible, every cut marked, all three students speak.
- [ ] Scenes 2 and 12 added test orders. Count again before quoting totals in the report.
