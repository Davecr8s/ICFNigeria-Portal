# Environments and deployment

|           | Development               | Test                       | Staging                            | Production                          |
| --------- | ------------------------- | -------------------------- | ---------------------------------- | ----------------------------------- |
| `APP_ENV` | `development`             | `test`                     | `staging`                          | `production`                        |
| Data      | Synthetic                 | Synthetic, erased by tests | Synthetic or approved anonymised   | Real                                |
| Address   | `http://localhost:3000`   | `http://localhost:3210`    | HTTPS, not decided                 | HTTPS, not decided                  |
| Email     | Saved to disk             | Saved to disk              | Resend, to named testers only      | Disabled until a provider is added  |
| Payments  | Practice provider         | Mock                       | Disabled, later Paystack test mode | Disabled, later live after sign-off |
| Files     | Local disk                | Local disk                 | Disabled until storage is added    | Disabled until storage is added     |
| Scanning  | Finds the test virus only | Finds the test virus only  | Disabled, so uploads are refused   | Disabled, so uploads are refused    |

| Applications | Open, placeholder notice | Open; closed on a second test server | Closed unless switched on | Closed until every service and the notice are ready |
| Earlier records | Open, invented files only | Open | Closed unless switched on | Refuses to start if open, until P38 |
| Invitations | Open | Open; closed on a second test server | Closed unless switched on | Refuses to start if open, until the totals of the move are signed |

Staging and production **do not exist yet**. Their settings are prepared in `deploy/staging.env.example` and `deploy/production.env.example`, without any value that is secret. Each needs its own database, storage, secrets and provider accounts.
Nothing is copied from production to another environment. Staging asks for a password before every page and says on each that it is a practice copy.

The app and worker check their settings at startup and stop if any are missing or unsafe. For example, a live Paystack
key is refused outside production. On staging and production they, and the migration command, also stop if the database holds any
account whose address ends in `.test`. All settings are described in `.env.example`.

Each database also holds the name of its environment. The portal, worker, migration, backup and monitor refuse a database of another one, so a copy of production cannot be started elsewhere. See [decision 39](decisions/0039-environments-backups-and-alerts.md).

Local files and emails are kept in `.data`, which Git ignores. Tests use `.data/test`. The app and worker must share the same storage.

## Database logins

- `DATABASE_MIGRATION_URL`: owns the tables. Used only while migrating. Never give it to the running app.
- `DATABASE_URL`: used by the app and worker. It cannot change tables, edit history or delete business records. They refuse to start with a login that can.
- On a server both must end in `?sslmode=verify-full`, unless the database is on the same computer. The host's certificate must be one that can be checked.

## Who may release

| To         | Needs                                                                                                        | How                              |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| Staging    | The product lead's approval of this one release ([decision 44](decisions/0044-temporary-staging.md))         | A person follows the steps below |
| Production | The Board's or its delegate's approval, a **Go** in the [checklist](release-1a-readiness.md), a fresh backup | A person follows the steps below |

**Nothing releases by itself.** CI has no access to any server and holds no secret. Before each release run, with the settings of that server:

```
RELEASE_APPROVED_BY="name" RELEASE_COMMIT=<whole commit number> npm run check:release -- 1A
```

It says every reason against the release, and changes nothing.

## Steps for staging (rehearsed locally, not on a server)

First time only: create the server, the database with its two logins, and the secrets, all made for staging. Fill in `deploy/staging.env.example` in the host's secret store. Put the server's address in the [domain](runbooks/web-address.md). Use invented data only.

1. `npm ci`, `npm run build`, then `npm prune --omit=dev`.
2. Run `node dist/backup.mjs`. It must end without an error. See [backups](runbooks/backups.md). On an empty new server there is nothing to back up.
3. With both database URLs set, run `node dist/migrate.mjs` from the project folder (it reads `db/migrations`).
4. Restart the app (`npm start`) and worker (`npm run worker`) under a process manager.
5. Check that `/api/health` returns 200.
6. On the host's schedule: the backup every night, and `node dist/monitor.mjs` every five minutes. Ask the host to check `/api/health` from outside too.
7. On a new system only, set up the first two officers. See the [access runbook](runbooks/staff-access.md).

Practise a move of existing records, its rollback and its recovery with `npm run rehearse:migration`. It works only on this computer's own databases: see [existing records](migration.md).

Practise the whole day of the move, with a stop, the way back and the first invitations, with `npm run rehearse:cutover`, after `npm run build`. `npm run check:cutover` says what speaks against each step on a server: see the [cutover runbook](runbooks/cutover.md).

Practise the encrypted backup, the restore, the alerts and a change of the secret with `npm run rehearse:operations`, after `npm run build`.

Practise a staging copy, with its password, its testers and a pretend email service, with `npm run rehearse:staging`, after `npm run build`.

Practise the busy day, outages, a restore and going back with `npm run rehearse:recovery`, after `npm run build`. It also uses only databases of its own on this computer.

Whether a release may happen at all is in the [go/no-go checklist](release-1a-readiness.md).

To go back, redeploy the previous build. Migrations only move forward, so each must keep the previous version working.

The reverse proxy must handle TLS and add the real client address at the end of `X-Forwarded-For`, or replace the header. `TRUSTED_PROXIES` names the host's own servers, and nobody else may be able to reach the portal directly.
Limits on sign-in, on starting an application and on refused payment notices depend on it. Its access log must leave out query strings, because staff searches put
names in the address. The host must also supply the correct system time and restart failed processes.
