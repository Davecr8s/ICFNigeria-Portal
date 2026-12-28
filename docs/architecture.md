# Architecture

One Next.js application and one background worker share a PostgreSQL database. The public ICF Nigeria website stays
separate and links to the portal. It runs on WordPress; the portal shares no login, database or hosting account with it.

```mermaid
flowchart LR
  Person[Member, staff or Board] --> Proxy[TLS reverse proxy]
  Proxy --> App[Next.js app]
  App --> DB[(PostgreSQL: data, audit, job queue)]
  Worker[Background worker] --> DB
  Worker -. planned .-> Email[Email provider]
  App -. planned .-> Pay[Paystack]
  App -. planned .-> Files[Private file storage]
  Worker -. practice version only .-> Zoom[Zoom]
```

## Layout

| Folder          | Holds                                                                        | May import                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app`       | Routes and pages                                                             | modules, platform, ui                                                                                                                 |
| `src/modules/*` | Business areas, each behind an `index.ts`                                    | other modules' `index.ts`, platform, ui. The module `website` also what can be edited, in `src/website/pages`, `lists` and `pictures` |
| `src/platform`  | Settings, database, sign-in, permissions, audit, jobs, messages, files, logs | platform                                                                                                                              |
| `src/ui`        | Design tokens and shared components                                          | ui                                                                                                                                    |
| `src/worker`    | Background job entry point                                                   | modules, platform                                                                                                                     |
| `db/migrations` | Reviewed SQL, applied in order                                               |                                                                                                                                       |

## How a request is authorised

1. `src/proxy.ts` adds a Content-Security-Policy. It makes no access decision.
2. The page or action calls `requirePermission`.
3. The session and current roles are read from the database, so revocation applies to the next request.
4. `decide` allows the action only if a role grants it and, for staff and Board, this session passed two-step verification.
5. One person's record also needs `requireOwnRecord`. Changes to access also need `requireConfirmation`. Refusals are audited.

## Changes and side effects

A business change, its audit event and its queued jobs commit in one transaction. The worker retries failed jobs twelve
times with growing delays, then moves them to `<queue>.failed`, where the Background jobs page shows them. A job can run more than once, so
handlers must tolerate repeats.

See [contracts](contracts.md) for commands, queries, endpoints and transactions, the [operations plan](operations.md) for
topology, monitoring and ownership, and [dependencies](dependencies.md) for packages.

The state of each connection and feature is in [settings](handover/settings.md). An engineer who is new here starts with the
[technical handover](handover/README.md).

## Not decided yet

Hosting provider, email provider, file storage and malware scanning, monitoring service, and expected user volumes.
See [decisions needed](requirements.md#5-decisions-needed).
