# Operations plan

**Planned, not provisioned.** No server, domain, subscription or credential has been created. See
[decision 5](decisions/0005-hosting.md).

## Topology

```mermaid
flowchart LR
  Site[Public WordPress site] -->|links only| P
  subgraph Prod[Production]
    P[Reverse proxy with TLS] --> A[App]
    A --> D[(PostgreSQL)]
    W[Worker] --> D
    D --> B[(Encrypted backups, separate location)]
  end
  subgraph Stage[Staging, synthetic data]
    SP[Reverse proxy] --> SA[App and worker]
    SA --> SD[(Separate PostgreSQL)]
  end
  Dev[Developer computer and CI] -->|approved release| Stage
  Stage -->|same commit, manual approval| Prod
```

Settings and release steps are in [environments](environments.md).

## Database changes

1. Edit the schema, generate SQL and review it with the code.
2. CI applies every migration to an empty database, twice.
3. Back up, then apply to staging, then production, using the owner login.
4. Add first, remove later: add, copy, switch, and remove only in a later release. Migrations never run at app startup.

## Checks

| Stage              | Checks                                                | State                       |
| ------------------ | ----------------------------------------------------- | --------------------------- |
| Every change       | Format, lint, types, unit tests, dependency audit     | Written in CI; runs locally |
| Every change       | Database tests on PostgreSQL 17, build, browser tests | Written in CI; runs locally |
| Staging release    | Health, sign-in, worker, one email                    | Needs staging               |
| Production release | The above, backup taken, owner approval               | Needs production            |

CI has never run because there is no hosted repository.

## Monitoring

| Signal                                             | Alert when               | First action                                                      |
| -------------------------------------------------- | ------------------------ | ----------------------------------------------------------------- |
| `/api/health` from outside                         | Two failures in a row    | Check database, then app process                                  |
| Failed jobs (`*.failed`)                           | Any                      | Follow the [failed jobs runbook](runbooks/failed-jobs.md)         |
| Oldest waiting job                                 | Over 10 minutes          | Check the worker                                                  |
| App errors                                         | Unusual rise             | Compare with the latest release                                   |
| Payments and notices that need checking            | Any                      | Follow the [payment notices runbook](runbooks/payment-notices.md) |
| Approved refunds not recorded, or money to check   | Older than a few days    | Follow the [corrections runbook](runbooks/corrections.md)         |
| Transfers unallocated, or waiting for approval     | Older than a few days    | Follow the [bank transfers runbook](runbooks/bank-transfers.md)   |
| Differences to explain, or payouts not in the bank | Older than a few days    | Follow the [reconciliation runbook](runbooks/reconciliation.md)   |
| Files of earlier records that wait for a decision  | During a move of records | Follow the [cutover runbook](runbooks/cutover.md)                 |
| Backup                                             | Missing or failed        | Run again the same day                                            |
| Disk, memory, certificate expiry                   | 80% used; 21 days left   | Extend or renew                                                   |

Limits are starting points for D20, not agreed service levels. Tools and contacts are not chosen.

## Workload assumptions

**ICF Nigeria has not supplied numbers.** These are our test targets, to be replaced by D20.

| Assumption            | Planning figure                             |
| --------------------- | ------------------------------------------- |
| Member records        | 1,000                                       |
| Busiest day           | 300 renewals, half within two hours         |
| People active at once | 50                                          |
| Largest event         | 300 registrations                           |
| Files                 | 5 per member, up to 10 MB each: about 50 GB |

One app process, one worker and one database should be enough at this size. A rehearsal on the development computer handled 290 renewals in under a minute with 50 people signed in, then an outage of the
provider and the database, a restore and the previous build: see its [report](evidence/p36/recovery.md). A load test on staging must still prove it.

The steps for each day, an incident, an outage, a restore and going back are in a [draft runbook](runbooks/operations.md). It is not published, because no contact is confirmed (D20).

## Production ownership

| Item                        | Should be held by          | Day-to-day                           | State           |
| --------------------------- | -------------------------- | ------------------------------------ | --------------- |
| Domain and DNS              | ICF Nigeria                | Website custodian                    | Holder unknown  |
| Portal hosting and database | ICF Nigeria                | Developer under support terms, or IT | Not created     |
| Backups and restore tests   | ICF Nigeria                | Technical support                    | Not created     |
| Payment account             | ICF Nigeria                | Finance                              | Holder unknown  |
| Email and Zoom              | ICF Nigeria                | IT, Education                        | Holders unknown |
| Source code                 | To agree in the contract   | Developer                            | Local only      |
| Secrets                     | ICF Nigeria                | Two named people                     | Not created     |
| Incidents                   | Contact named by the Board | Technical support                    | Not named (D20) |

No account should depend on one person or a personal email address.
