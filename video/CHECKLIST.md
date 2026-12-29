# Setup checklist

Git Bash, repository folder. **Never run `export MSYS_NO_PATHCONV=1` in a terminal used for scenes 4, 5 or 12**: curl and
Node then cannot find the scripts' temporary files. The commands that need it have it at their start.

**The day before**
- [ ] The scheduler of scene 11 is committed. Close other programs. No sleep: plug the PC in, sleep "Never".
- [ ] `cd backend && mvn -q -DskipTests package` and `cd frontend && npm install && npm run build`
- [ ] One full rehearsal. Try `counts.sql`, `before-after.sql` and the console line of scene 4: they are new. Time scene 10.
- [ ] **Free space on C:** a full backup needs about 12.5 GB free, or it is refused. On 29 December only 6.4 GB was free.
- [ ] Do not record across 21:00, when the scheduled backup starts.
- [ ] Two browser profiles: customer signed in, cart empty; merchant 1 signed out. Network panel open, `allow pasting` done.
- [ ] Terminal at least 190 columns wide. Notifications off. `.env` closed.

**Block A: scenes 1 to 10** (backend on; Kibana and `mysql2` off)
- [ ] `docker compose up -d --wait`, then `docker compose stop backup-scheduler`
- [ ] `docker compose --profile monitoring stop kibana collector` and `docker compose --profile second stop mysql2`
- [ ] Terminal 2: `cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=demo`
- [ ] Terminal 3: `cd frontend && npx vite preview --port 5173`
- [ ] For scene 7, about a minute: `DATED=1 DURATION=60 bash db/baseline/measure.sh data/video/workload`.
      Do not restart MySQL before scene 7 is recorded.
- [ ] Open a few pages once, so the first request is not on camera.
- [ ] After scene 3: product 1 gets its title (`Travel Steel Seeds Pack`) back, and **Take away** 5. Before every new take of scene 2: empty cart.

**Block B: scenes 11 to 13** (backend and Kibana off)
- [ ] Ctrl+C in terminal 2.
- [ ] `docker compose up -d backup-scheduler`, then a fresh backup, so the restore is short:
      `bash backup/backup.sh full`, then `bash backup/backup.sh daily` (2 to 3 minutes together). If one is already running, wait for it.
- [ ] Record scene 11. Then `docker compose stop backup-scheduler`.
- [ ] Record scene 12 (about 10 minutes). It empties `mysql2` and stops it at the end.
- [ ] `bash replication/setup.sh` makes `mysql2` a replica again. Then record scene 13 (about 4 minutes).

**Block C: scenes 14 and 15** (backend and Kibana on, `mysql2` off)
- [ ] `docker compose --profile second stop mysql2`. Kibana and `mysql2` do not fit in memory together.
- [ ] Start the backend again as in block A, then `bash monitoring/setup.sh`
- [ ] Sign in at <http://127.0.0.1:5601> as `elastic`, off camera. **Dashboards → ShopSphere health**.
- [ ] Terminal 4, just before recording: `node monitoring/load.mjs --seconds 180 --workers 4`

**Afterwards**
- [ ] `docker compose --profile monitoring stop collector kibana` and `docker compose up -d backup-scheduler`
- [ ] Watch the whole video once: under 15:00, no password visible, every cut marked, all three students speak.
- [ ] Scenes 2 and 12 added test orders. Count again before quoting totals in the report.
