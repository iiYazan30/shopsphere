# Step 17: backup, and a restore that was really tried

29 December 2026. `bash backup/restore-demo.sh` runs the whole step ([output](restore-demo.txt)): full backup, a price
change, daily backup, two more price changes that only the binary log knows about, restore on the second server,
comparison. How to use the scripts: [backup/README.md](../../backup/README.md).

| What | Time | Size |
|---|--:|--:|
| Full backup, compressed | 69 s (101 s the first time) | 6.1 GB, from about 21 GB |
| Daily backup, almost nothing changed | 28 s | 2 MB |
| Unpacking the full backup | 265 s (460 s the first time) | |
| Applying the redo log and the daily backup | 20 s | |
| **Restore, from the command to a working server** | **298 s** | 21 GB |

**Check:** both servers have the same transactions, and `CHECKSUM TABLE` is equal for all 13 tables.

The first trial stopped halfway: XtraBackup removes the daily backup's position file while applying it, and the script
looked for it afterwards. The first comparison printed PASS although Docker was off and both answers were empty. The
script now fails unless both servers answer for every table.

**Limits:** the backups are on the same disk as the database. The weekly and daily commands are not scheduled. The
shop's backend was stopped during the trial, so nothing here measures how much a backup slows the shop. The backup
account cannot read the shop's tables ([proof](account.txt)).
