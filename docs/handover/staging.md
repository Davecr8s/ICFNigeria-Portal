# Staging from nothing, and back from a backup

For an engineer with a new server. **Nobody has done this on a real server yet** (D17). The commands below were practised on one computer with a PostgreSQL of its own: see the [record](../evidence/p39/setup-and-restore.md). Write down where you had to ask or guess, and correct this page.

**Before you start:** the product lead approved this one release, the server and the address exist, and you hold no production secret. Staging holds invented data only. It may run in the developer's account for now: [decision 44](../decisions/0044-temporary-staging.md).

**What testers can do:** join, decide applications, invite, issue invoices, publish events, hand over an office, look at the figures. **What they cannot:** pay, or anything with a file. See [settings](settings.md). `npm run rehearse:staging` practises steps 2, 4 and 5 on one computer with a pretend email service.

## What the server needs

| Need                                          | Why                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Node.js, the version in `.nvmrc`              | Runs the portal, the worker and the commands                                                                  |
| PostgreSQL 17, and its programs of version 17 | Records and background work. The programs make and restore backups                                            |
| Caddy, in front                               | Gets the certificate, and passes on the visitor's real address. The portal refuses an address without `https` |
| systemd (part of Ubuntu and Debian)           | Starts the portal and the worker again, makes the backup each night, and looks every five minutes             |
| A second place for backups                    | A backup on the same server is lost with it                                                                   |
| A firewall                                    | Open to the outside: 80 and 443, and 22 for the people who look after it                                      |

## 0. The accounts, by the product lead

1. **Server:** Ubuntu or Debian, 2 processors and 4 GB or more, with automatic security updates.
2. **Address:** a name of our own for staging, pointing to that server. Never a name of ICF Nigeria without its approval.
3. **Resend:** an account of the company, with two-step verification. Confirm the domain that messages come from: it asks for three or four DNS records. Then make a key that **may only send, and only from that domain**. Switch off the counting of opened messages and clicked links.
4. **Testers:** a list of people who agreed that their address is used, and that Resend keeps their messages for 30 days in the United States.

No password or key goes into a chat, an email or this project.

## 1. The database

As the administrator of PostgreSQL, with two new passwords that are used nowhere else. In `psql`, `\password` asks for a password without showing it or keeping it in the history.

```sql
create role icf_owner login;
create role icf_app login;
create database icf_staging owner icf_owner;
revoke all on database icf_staging from public;
grant connect on database icf_staging to icf_app;
```

Then `\password icf_owner` and `\password icf_app`. The first login owns the tables and is used only by the commands in steps 3, 5 and 6. The portal gets the second one, which cannot change tables or delete history. It refuses to start with the first.

## 2. The settings

1. Take [staging.env.example](../../deploy/staging.env.example) as the list of names. On the server make three files in `/etc/icf`, owned by `root` and readable by nobody else (`chmod 600`). systemd reads them.

   | File           | Holds                                                                                                                        | Given to                    |
   | -------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
   | `portal.env`   | Everything, except the names in the next two rows                                                                            | The four programs           |
   | `commands.env` | `DATABASE_MIGRATION_URL`, `BACKUP_KEY`, `BACKUP_DIR=/var/backups/icf`, `BACKUP_KEEP_DAYS`                                    | The backup only             |
   | `monitor.env`  | `BACKUP_DIR=/var/backups/icf`, `ALERT_EMAIL`, `ERROR_LOG=/var/log/icf/portal.log`, `MONITOR_STATE=/var/lib/icf/monitor.json` | The look every five minutes |

2. Fill in `APP_URL`, `DATABASE_URL`, `AUTH_SECRET`, `SITE_PASSWORD` and `TRUSTED_PROXIES=127.0.0.1`. Without them the portal stops and names what is missing. For email: `EMAIL_MODE=resend`, `RESEND_API_KEY`, `EMAIL_FROM` and `TESTER_EMAILS`. `ALERT_EMAIL`, `MEMBERSHIP_ALERT_EMAIL`, `SUPPORT_EMAIL` and `CONTACT_EMAIL` must be testers too.
3. Both database addresses end in `?sslmode=verify-full`, unless the database is on the same computer.
4. `DATABASE_MIGRATION_URL`, `BACKUP_KEY` and `BACKUP_DIR` go only to the commands, never to the running portal or worker.

## 3. The portal

Make a user without a login: `useradd --system icf`. Make `/srv/icf/<commit>` with the approved commit, `/var/backups/icf`, `/var/log/icf` and `/var/lib/icf`, all owned by that user. In the folder with the commit:

```
npm ci
npm run build
npm prune --omit=dev
```

Then let `/srv/icf/current` point to that folder, and change the database, as `root` so that the settings can be read:

```
cd /srv/icf/current
systemd-run --wait --pipe -p User=icf -p WorkingDirectory=/srv/icf/current \
  -p EnvironmentFile=/etc/icf/portal.env -p EnvironmentFile=/etc/icf/commands.env node dist/migrate.mjs
```

It must say `Database is up to date.` It writes into the database that it belongs to staging. After that, a program with the settings of another environment refuses it.

## 4. Start

1. Copy `deploy/server/*.service` and `*.timer` to `/etc/systemd/system`, `icf-portal.logrotate` to `/etc/logrotate.d/icf-portal`, and the `Caddyfile` to `/etc/caddy`. Give Caddy `PORTAL_HOST`, the name without `https://`. Then: `systemctl daemon-reload`, `systemctl enable --now icf-portal icf-worker icf-backup.timer icf-monitor.timer`, and `systemctl reload caddy`.
2. `/api/health` must answer `{"status":"ok","database":"ok"}`, first on the server and then from outside.
3. Wait two minutes, then `systemctl start icf-monitor` and read `journalctl -u icf-monitor`. It names what is wrong, such as a missing backup. Sooner than that, it says that the worker has stopped.
4. From another network, open the address. The browser must ask for the password. Any name will do, and a wrong password must not let you in. Every page must say "Practice copy".

## 5. The first two people

With people who agreed to test and are in `TESTER_EMAILS`. Run it with `systemd-run` as in step 3, with `--pty` in place of `--pipe`, and only `portal.env`. The command refuses invented addresses such as `@example.org` on a server, so each tester needs a real one.

```
node dist/first-officers.mjs
```

It asks for a President, a Secretary and where the approval is written down. It works once for each system. Everybody else gets a role inside the portal.

**Try the email service now.** Ask twice for a new password, and look at Resend: one message for each. Ask for an account with an address that is not a tester: nothing may arrive. The portal was built from its description only, so write down any answer that differs.

Then open the features for the test in `portal.env`, as [settings](settings.md) allows, and restart both programs. There is no command that fills staging with sample records: the sample accounts are refused on every server, on purpose. Testers enter invented records by hand.

## 6. Back up, and restore into an empty place

While `STORAGE_MODE` is `disabled`, the backup holds the records only and says "No storage service is connected, and the records name no file". That is right for a new staging. Backups of files must be practised again when a storage service is chosen (D19).

The programs of PostgreSQL 17 must be on the path, or `PG_BIN` must name their folder. Run the commands with `systemd-run` as in step 3, so that they get their settings. The nightly backup needs nothing from you.

```
node dist/backup.mjs
node dist/backup.mjs check <folder of the backup>
```

Make an empty database, as in step 1 but with another name, owned by `icf_owner`. Put its address into `RESTORE_DATABASE_URL`. Then:

```
node dist/backup.mjs restore <folder of the backup> <empty folder for files>
```

It must say `yes` twice: records and files are identical. Then run `node dist/migrate.mjs` with both database addresses pointing at the restored database, so that the portal's login gets its rights there. Start the portal and the worker on it and look at `/api/health`.

Write down how long it took. That number is the honest answer to "how long are we away?" (D20).

## 7. Finish

- [ ] Health answers from outside, and plain `http` leads to `https`.
- [ ] The portal's own port, 3000, and the database cannot be reached from outside.
- [ ] Without the password no page opens. An address that is not a tester gets no email.
- [ ] The log of Caddy holds no `?` with a link or a name after it.
- [ ] A backup was made, checked and restored, and the copy was removed.
- [ ] A copy of the backup is in the second place, and its key is kept somewhere else.
- [ ] The monitor runs, and an alert reached a person.
- [ ] Every page says that it is a practice copy.
- [ ] The day, the commit and your name are in the [log](../implementation-log.md).

## Afterwards

- When a tester leaves, take the address out of `TESTER_EMAILS`, restart both programs, and choose a new `SITE_PASSWORD`.
- When the tests are over, delete the database, the backups and the server, and close the key at Resend. Its messages end after 30 days.
- The files in `deploy/server` were checked by reading and by tests of their text. **No Linux server has run them yet.**

## If it does not start

| It says                                     | Reason                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Invalid environment settings, with names    | Those settings are missing or unsafe. The text says why                            |
| The database belongs to another environment | The address leads to the wrong database. Stop, and find out whose it is            |
| It refuses the login                        | The owner's address is in `DATABASE_URL`                                           |
| A test account exists                       | Sample data came into this database. Never remove it by hand: start with a new one |
| `/api/health` answers 503                   | The portal runs and the database does not answer                                   |
