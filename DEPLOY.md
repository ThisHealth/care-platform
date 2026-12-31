# Staging deployment (not yet performed by anyone)
## Server
1. A virtual machine in an Indian region with a persistent, encrypted disk. Install Node 22.13+ and poppler-utils. One server process only.
2. Unzip to /opt/care. Data goes in /var/lib/care (persistent disk, owned by a non-root `care` user, mode 700). Never use temporary or container-local storage.
3. Create two keys with `openssl rand -hex 32` (DATA_KEY, BACKUP_KEY). Keep a copy in a secret manager or offline, apart from data and backups. A lost key means lost data.
4. /etc/care.env (root only, mode 600):

       NODE_ENV=production
       DB=/var/lib/care/care.db
       DATA_KEY=...
       BACKUP_KEY=...
       SECURE=1
       APP_URL=https://staging.example.com
       TRUST_PROXY=1
       ADMIN_EMAIL=...          # first start only, then remove with the password
       ADMIN_PASSWORD=...

5. systemd unit: `User=care`, `WorkingDirectory=/opt/care`, `EnvironmentFile=/etc/care.env`, `ExecStart=/usr/bin/node server.js`, `Restart=always`.
6. HTTPS proxy, e.g. Caddyfile: `staging.example.com { reverse_proxy 127.0.0.1:3000 }`. Keep port 3000 closed to the internet.

## Optional settings
ANTHROPIC_API_KEY, AI_MODELS, AI_PRICES, AI_DAILY_LIMIT; EMBEDDINGS_URL, EMBEDDINGS_KEY, EMBEDDINGS_MODEL; RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET; RESEND_API_KEY, EMAIL_FROM; RATE_LIMIT (600/min), SESSION_IDLE_MIN (30), CHAT_RETENTION_DAYS (off).

## Database migration
Schema changes apply at startup. Before upgrading: stop, back up, replace code (keep /var/lib/care), start. The first start with DATA_KEY encrypts existing text. There is no downgrade; restore the backup instead. Key rotation is not supported yet.

## Backup and restore
Daily cron as the care user, with the env loaded: `node backup.js /var/backups/care/$(date +%F)`, then copy off the machine.
Restore: stop the service, move the old data away, `DB=/var/lib/care/care.db BACKUP_KEY=... node restore.js <folder>`, start with the same DATA_KEY.

## Monitoring
Poll /health from an external uptime service and alert on failure. Errors are JSON lines in `journalctl -u care`; no error tracking service is wired in.

## Checklist
- [ ] Synthetic data only
- [ ] Keys stored apart from data; restore rehearsed
- [ ] Every staff account has two-step sign in and saved recovery codes
- [ ] Claude chat, embeddings + Re-index, Razorpay test payment and webhook (https://your-host/api/webhooks/razorpay), and a password reset email all tried live
- [ ] Restart the machine and confirm data is still there

## Key rotation
1. Stop. Back up and run `node verify.js <folder>`.
2. Set DATA_KEY to the new key and DATA_KEY_OLD to the current one. Start; every organization is re-encrypted at startup.
3. Check a patient record, remove DATA_KEY_OLD, restart.
Keep the old DATA_KEY as long as you keep backups made with it. BACKUP_KEY rotation: change it for new backups and keep the old one for old files.

## Repeatable staging run (synthetic data)
1. Deploy as above. 2. Run every *_test.js and browser_*_test.py on a development machine, not against staging.
3. Create a "staging" organization, one doctor and one patient with invented details; run a chat, a test payment and a password reset.
4. Back up, `node verify.js`, restore on a second machine. 5. Reboot and recheck.

## Restart and recovery
systemd restarts the process; queued email and reminders are read from the database again. A corrupt database: stop, move it away, restore the latest verified backup. Changes since that backup are lost.

## Webhooks
Resend: https://your-host/api/webhooks/resend (email.delivered, email.bounced, email.complained); set RESEND_WEBHOOK_SECRET.

## Automatic backup expiry
Set BACKUP_DIR=/var/backups/care (writable by the care user) and BACKUP_RETENTION_DAYS (default 35; 0 turns it off), and write daily backups to $BACKUP_DIR/<date>. The app deletes folders older than that, only if every file in them ends in .enc. It does not create backups (keep the cron job), does not expire off-site copies, and ordinary deletion is not a secure disk wipe. Chat retention can be set per organization in Settings. Clinical records are never deleted automatically.
