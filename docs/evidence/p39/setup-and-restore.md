# Practice of the setup, staging and restore papers

26 December 2026, by the developer, on one Windows computer. Invented people only. Two empty folders with a copy of the project, a fresh install of every package in each, and two new PostgreSQL 17 servers of their own, so nothing of the usual development computer could help. All of it was removed afterwards.

**This proves that the commands in the papers work. It does not prove that somebody else can follow them,** and it was no real server. Both are still open in the [known limits](../../handover/known-limits.md).

## 1. The README, on a new computer

| Step                                                                        | Result                                                                                                                     |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                                    | Passed                                                                                                                     |
| `npm run setup:local`, `db:migrate`, `db:seed`                              | Passed, 13 seconds together                                                                                                |
| `npm run dev`                                                               | Passed: health is good, the start page and "Join" open                                                                     |
| `npm run worker:dev`                                                        | Passed. It warns `file_missing` for the samples, now explained in [local development](../../runbooks/local-development.md) |
| Sign in as a member, and take that guide's pictures again from this address | Passed, 5 of 5                                                                                                             |

The portal ran on another port than the README says, because this computer uses that one.

## 2. Staging from nothing

With the settings of staging, and a small server with a certificate in front.

| Step                                                    | Result                                                                                                                                               |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Logins and database, with the SQL of the paper       | Passed                                                                                                                                               |
| 3. Install, build, remove what only developers need     | First time **failed**: a new script of P39 did not pass the build. Corrected, then passed, 76 seconds with the next line                             |
| 3. `node dist/migrate.mjs`                              | Passed: `Database is up to date.`                                                                                                                    |
| 4. Health, on the server and through `https`            | Passed, both                                                                                                                                         |
| 4. Public pages. A staff page without a sign-in         | They open. It leads to the sign-in                                                                                                                   |
| 4. The monitor                                          | Passed: see the last lines of this section                                                                                                           |
| 5. The first two officers                               | The command works, and **neither can sign in**: both links are held, because no email service is connected. No password exists                       |
| 5. The same with `@example.org` or `.invalid` addresses | Refused, as it should be on a server. The paper now says so                                                                                          |
| 6. `node dist/backup.mjs`                               | **Failed**: "The create failed: unexpected". Nothing was saved. The cause is `STORAGE_MODE=disabled`, which every server has today. Defect DEF-39-02 |

Started too early, the monitor said that the worker had stopped. After two minutes it named three things, all true: no good backup, a failed backup, and a certificate that ends soon (ours was made for two days).

## 3. Back up and restore

With the settings of development, because of the defect above, and with the same built commands.

| Database                                     | Backup                                                         | Check  | Restore                                            | Portal on the copy |
| -------------------------------------------- | -------------------------------------------------------------- | ------ | -------------------------------------------------- | ------------------ |
| Two officers, no files                       | Made and checked in 0.8 s                                      | Passed | 62 records in 1.9 s, records and files both `yes`  | Not started        |
| All sample records, whose files do not exist | Kept, and it says that 16 files were missing. That is its rule | Passed | 523 records in 2.5 s, records and files both `yes` | Health is good     |

Each copy got its rights with `node dist/migrate.mjs`, as the paper says. A restore with real files was rehearsed in P37: see [operations](../p36/operations.md). The times say nothing about a server.

## 4. The backup again, after DEF-39-02 was corrected

26 December 2026, later the same day, with the settings of staging, the built commands and databases made for it on the usual local server, not a separate one.

| Step                                | Result                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| Backup with `STORAGE_MODE=disabled` | Passed: made and checked in 0.8 s                                                   |
| Check                               | Passed: every part opens                                                            |
| Restore into an empty database      | Passed: 49 records, records and files both `yes`. Our own comparison agreed         |
| `migrate` on the copy               | Passed. It adds one row of its own, so compare before this step                     |
| The monitor                         | It says nothing about the backup. The portal and worker did not run, and it said so |

## What was corrected in the papers

- Nobody can sign in on staging without an email service. Before, the settings page promised more.
- The backup could not work on a server. It can since the correction in section 4.
- Which addresses the first officers may have, where the PostgreSQL programs must be, and that the monitor needs two minutes.
- The label "Invented data" is on the pages behind the sign-in, not on the public ones.
