# ICF Nigeria Membership and Operations Portal

The chapter's portal for membership, dues, professional development and governance. **It is built, tested with invented
data, and used by nobody yet:** there is no server, and most features stay switched off until ICF Nigeria decides their rules.

| You are                                | Start here                                                     |
| -------------------------------------- | -------------------------------------------------------------- |
| A member, an officer or a Board member | [Guides](docs/guides/README.md)                                |
| An engineer who takes over             | [Technical handover](docs/handover/README.md)                  |
| Somebody who asks what is still open   | [Known limits and open matters](docs/handover/known-limits.md) |
| A contributor or coding agent          | [Rules](AGENTS.md), then the [log](docs/implementation-log.md) |

## Set up on your computer

You need Node.js 24 and PostgreSQL 17.

1. Install packages: `npm ci`
2. Create `.env.admin.local` with your local PostgreSQL administrator login:
   `POSTGRES_ADMIN_URL=postgresql://postgres:<password>@localhost:5432/postgres`
3. Create the databases and settings files: `npm run setup:local`
4. Create the tables: `npm run db:migrate`
5. Create invented accounts, one per role, and sample records: `npm run db:seed`. The password is printed once.
6. Start the portal: `npm run dev`, then open http://localhost:3000
7. In a second terminal, start background jobs: `npm run worker:dev`

Sign in as `member@example.test`, or as staff such as `secretary@example.test`. Staff and Board accounts are led to set up
two-step verification first, so have an authenticator app ready. Emails are saved to `.data/email` and never sent.
To apply as a new person, open http://localhost:3000/join, enter an invented `@example.test` address, then open the link in the newest file in `.data/email`.
To review it, sign in as `membership-director@example.test` and open Membership.
To see member records, open Members there. To decide about a suspension, sign in as `president@example.test` and open Membership status requests.
To try files, sign in as a member and open http://localhost:3000/style-guide/files with the worker running. Use invented files only.

## Commands

| Command                                            | Purpose                                                                                   |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run dev` / `npm run worker:dev`               | Run the portal / background jobs with reload                                              |
| `npm run build`                                    | Build the portal, the worker and the migration command                                    |
| `npm start` / `npm run worker`                     | Run the built portal / worker                                                             |
| `npm run db:generate` / `db:migrate` / `db:seed`   | Write a migration / apply migrations / add invented records                               |
| `npm run db:reset -- --yes`                        | Erase and rebuild the local development database                                          |
| `npm run access:first-officers`                    | Set up the first President and Secretary, once per system                                 |
| `npm run lint`, `typecheck`, `format`              | Static checks and formatting                                                              |
| `npm run test:unit` / `test:integration`           | Fast tests / tests against PostgreSQL                                                     |
| `npm run uat` / `npm run readiness`                | Run every test on databases of its own / rewrite the go/no-go lists                       |
| `npm run rehearse:migration` / `rehearse:recovery` | Practise a move of records / a busy day, outages, a restore and going back                |
| `npm run rehearse:operations`                      | Practise an encrypted backup, a restore, every alert and a change of the secret           |
| `npm run rehearse:cutover`                         | Practise the day of the move, with a stop and the way back                                |
| `npm run rehearse:staging`                         | Practise a staging copy, with a pretend email service                                     |
| `npm run check:migrations` / `check:secrets`       | Stop a risky database change / find secrets and real addresses                            |
| `npm run check:release`                            | Say what speaks against a release. It deploys nothing                                     |
| `npm run check:cutover`                            | Say what speaks against a step of the move, and print the totals. It changes nothing      |
| `npm run guides:pictures`                          | Take the pictures of the guides again, from a throwaway copy with invented people         |
| `npm run backup` / `monitor` / `secret:change`     | The commands that a server runs on a schedule or by hand                                  |
| `npm run test:e2e`                                 | Browser tests against the last build. First run: `npx playwright install chromium webkit` |

Integration and browser tests share `icf_test`, so run them one after the other. Integration tests erase it.

## Documentation

- [Rules for contributors and agents](AGENTS.md)
- [Guides for each role](docs/guides/README.md) and the [training plan](docs/training/README.md)
- [Technical handover](docs/handover/README.md): [staging](docs/handover/staging.md), [settings](docs/handover/settings.md), [accounts and owners](docs/handover/accounts-and-owners.md), [known limits](docs/handover/known-limits.md) and [measures](docs/handover/measures.md)
- [Change log](CHANGELOG.md)
- [Architecture](docs/architecture.md) and [decisions](docs/decisions/)
- [Environments and deployment](docs/environments.md)
- [Where the portal could run, a comparison for the Board](docs/hosting-options.md)
- [Design](docs/design.md)
- [Contracts](docs/contracts.md), [operations plan](docs/operations.md) and [dependencies](docs/dependencies.md)
- [Security and threat model](docs/security.md)
- [Workflow maps (draft)](docs/workflows.md) and [role matrix (draft)](docs/role-matrix.md)
- [Gate 0 decision sheet](docs/gate-0.md)
- [Requirements register, conflicts and decisions needed from ICF Nigeria](docs/requirements.md)
- [Traceability: owner, phase and test ID for each requirement](docs/traceability.csv)
- [Acceptance testing](docs/uat.md), the go/no-go checklists of [Release 1A](docs/release-1a-readiness.md) and [Release 1B](docs/release-1b-readiness.md), and the [security review and defects](docs/security-review-p34.md)
- [Privacy, a draft for the privacy lead](docs/privacy.md)
- [Data dictionary](docs/data-dictionary.md)
- Runbooks for the departments: [checking applications and records](docs/runbooks/verification.md), [dues and receipts](docs/runbooks/dues-and-receipts.md), [bank transfers](docs/runbooks/bank-transfers.md), [corrections](docs/runbooks/corrections.md), [payouts and reports](docs/runbooks/reconciliation.md), [attendance](docs/runbooks/attendance.md), [certificates](docs/runbooks/certificates.md), [minutes](docs/runbooks/minutes.md), [staff access and handover](docs/runbooks/staff-access.md), [support](docs/runbooks/support.md) and [interim renewals](docs/runbooks/interim-renewals.md)
- Runbooks for IT: [local problems](docs/runbooks/local-development.md), [operations and incidents](docs/runbooks/operations.md), [backups](docs/runbooks/backups.md), [secrets](docs/runbooks/secrets.md), [web address](docs/runbooks/web-address.md), [failed jobs](docs/runbooks/failed-jobs.md), [payment notices](docs/runbooks/payment-notices.md) and [the move](docs/runbooks/cutover.md)
- [Implementation log](docs/implementation-log.md)
