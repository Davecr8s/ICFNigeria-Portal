# Staging from nothing, and back from a backup

For an engineer with a new server. **Nobody has done this on a real server yet** (D17). The commands below were practised on one computer with a PostgreSQL of its own: see the [record](../evidence/p39/setup-and-restore.md). Write down where you had to ask or guess, and correct this page.

**Before you start:** the product lead approved this one release, the host is decided, and you hold no production secret. Staging holds invented data only.

**What you can show today:** the public pages and `/api/health`. **A backup cannot be made there yet** (step 6). **Nobody can sign in,** because no email service is connected and the first officers choose their password with an emailed link (D18). Most features are refused as well: see [settings](settings.md).

## What the server needs

| Need                                          | Why                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| Node.js, the version in `.nvmrc`              | Runs the portal, the worker and the commands                                           |
| PostgreSQL 17, and its programs of version 17 | Records and background work. The programs make and restore backups                     |
| A server in front with a certificate          | The portal refuses an address without `https`. It passes on the visitor's real address |
| Something that restarts a stopped program     | The portal and the worker are two programs                                             |
| A schedule                                    | Backup every night, monitor every five minutes                                         |
| A second place for backups                    | A backup on the same server is lost with it                                            |
| A store for secrets                           | No secret is kept in a file of the project                                             |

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

1. Take [staging.env.example](../../deploy/staging.env.example) as the list of names. Put the values in the secret store, not in a file here.
2. Fill in `APP_URL`, `DATABASE_URL`, `AUTH_SECRET` and `TRUSTED_PROXIES`. Without them the portal stops and names what is missing.
3. Both database addresses end in `?sslmode=verify-full`, unless the database is on the same computer.
4. `DATABASE_MIGRATION_URL`, `BACKUP_KEY` and `BACKUP_DIR` go only to the commands, never to the running portal or worker.

## 3. The portal

In an empty folder with the approved commit:

```
npm ci
npm run build
npm prune --omit=dev
node dist/migrate.mjs
```

The last one must say `Database is up to date.` It writes into the database that it belongs to staging. After that, a program with the settings of another environment refuses it.

## 4. Start

1. Start the portal with `npm start` and the worker with `npm run worker`, both under the program that restarts them.
2. `/api/health` must answer `{"status":"ok","database":"ok"}`, first on the server and then from outside.
3. Wait two minutes, then run `node dist/monitor.mjs`. It names what is wrong, such as a missing backup. Sooner than that, it says that the worker has stopped.
4. Put `backup` and `monitor` on the schedule: see [environments](../environments.md#steps-for-staging-rehearsed-locally-not-on-a-server).

## 5. The first two people

Only once an email service is connected, and with people who agreed to test. The command refuses invented addresses such as `@example.org` on a server, so each tester needs a real one.

```
node dist/first-officers.mjs
```

It asks for a President, a Secretary and where the approval is written down. It works once for each system. Everybody else gets a role inside the portal.

There is no command that fills staging with sample records: the sample accounts are refused on every server, on purpose. Testers enter invented records by hand, or import the invented files in `tests/fixtures`, once those features may be opened.

## 6. Back up, and restore into an empty place

**This stops on every server today.** While `STORAGE_MODE` is `disabled`, the first command ends with "The create failed: unexpected" and saves nothing, not even the records (defect DEF-39-02). Until it is corrected, practise this step on your own computer with the development settings. The steps after it were practised that way.

The programs of PostgreSQL 17 must be on the path, or `PG_BIN` must name their folder.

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
- [ ] The portal's own port cannot be reached from outside.
- [ ] A backup was made, checked and restored, and the copy was removed.
- [ ] The monitor runs, and an alert reached a person.
- [ ] Search engines are kept away, and the pages behind the sign-in say that the data is invented.
- [ ] The day, the commit and your name are in the [log](../implementation-log.md).

## If it does not start

| It says                                     | Reason                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Invalid environment settings, with names    | Those settings are missing or unsafe. The text says why                            |
| The database belongs to another environment | The address leads to the wrong database. Stop, and find out whose it is            |
| It refuses the login                        | The owner's address is in `DATABASE_URL`                                           |
| A test account exists                       | Sample data came into this database. Never remove it by hand: start with a new one |
| `/api/health` answers 503                   | The portal runs and the database does not answer                                   |
