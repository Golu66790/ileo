# Upgrade from V1 to Premium V2
V2 includes additive migrations for the database schema and stock fingerprints.
1. Stop the V1 bot in Pterodactyl or your terminal.
2. Back up the entire V1 folder, including .env, data/store.sqlite, and any remaining SQLite WAL/SHM files. Keep this backup private. Save the original STOCK_KEY separately. A different key cannot decrypt old delivery codes.
3. Extract the V2 files into a separate folder. Copy the **original .env**, and the existing database/data directory into the new folder. Merge optional V2 settings from .env.example without replacing old values.
4. Run `npm ci`, then `npm run backup` and `npm start`. The startup migration adds columns/tables and backfills keyed stock fingerprints without deleting old stock. If startup fails, stop and inspect; do not reset the database or key.
5. Open the dashboard at your existing address. Username is owner; the original ADMIN_PASSWORD still works if it is 24–256 characters. New controls are off by default unless configured. Test old paid delivery, inventory balances, coupons, then set new roles, security, MFA and backups.
6. Update startup location on the Pterodactyl panel if needed. New guild command definitions register automatically at startup.
7. Keep the V1 backup. Do not run V1 and V2 simultaneously against the same SQLite file, and do not downgrade a migrated file in place. If restoring V1, use its pre-upgrade snapshot and account for new transactions separately.

## Restore V2 database from a backup
Stop the bot; back up current files. Restore the selected SQLite snapshot as the configured DB_PATH. Move the previous database and its matching -wal/-shm files to a separate safe folder before replacing; do not mix them with the restored snapshot. Use the same STOCK_KEY. Start and check product counts, paid orders and delivery. A restored backup may omit newer payments: reconcile provider statements before accepting new orders, and never redeliver new items for payments already fulfilled.
