# Security and privacy review, Release 1A

Date: 25 December 2026. Done by the developer on one computer, with invented data. **It is not independent and it is not a certificate.** A qualified person who did not
build the portal must still review it (D16). The threats and what protects against each are in [security.md](security.md).

## Findings

| ID        | Severity | What was found                                                                                                                                                                                                                               | Correction                                                                                                                                            | Proved by                                                    | State |
| --------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----- |
| SEC-25-01 | Blocking | When a database query failed, the server wrote the query **with its values** to its log. That could be an email address or a name. It needed a fault or an outage. The database here holds invented people only, so nobody real was affected | Errors are now written by their kind, code and place only                                                                                             | `safe-console.test.ts`, and the database outage in the drill | Fixed |
| SEC-25-02 | Major    | Anyone could call the address for payment notices without limit. No forged notice counted, but a flood could fill the log and keep the server busy                                                                                           | After 20 refused notices in a minute a network address must wait. Signed notices never count. A real one refused meanwhile is recovered by the worker | `posting.test.ts`, `payment-notices.test.ts`                 | Fixed |
| SEC-25-03 | Minor    | An address with a zero character caused a server error on some pages and files. No detail was shown                                                                                                                                          | Such an address is refused at the door                                                                                                                | `safety.spec.ts`                                             | Fixed |
| SEC-25-04 | Minor    | A signed-in person could put up to 100 characters of their own text into the audit history, by asking for a file with a strange name                                                                                                         | Only something shaped like an ID is kept. Anything else is recorded as "malformed"                                                                    | `safety.spec.ts`, `files.test.ts`                            | Fixed |

## What was checked

| Area                            | Result                                                                                                                          | Tests                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Other people's records          | Every role asked for every kind of record of another person. Refused, and a missing record looks the same                       | `security.test.ts`, `portal.spec.ts`                              |
| Getting more rights             | Pages, actions and downloads ask for their own permission first. Nobody can approve their own request                           | `routes.test.ts`, `policy.test.ts`, `access.test.ts`              |
| Requests from another website   | Every address that changes something refused three false origins, and so did a real form sent again from elsewhere              | `safety.spec.ts`                                                  |
| Script and database injection   | Seven hostile values in ten places on every page of six roles: no error and nothing ran. A name that looks like code stays text | `safety.spec.ts`                                                  |
| Files                           | Wrong types, renamed programs, the test virus, copied and expired links                                                         | `files.test.ts`, `files.spec.ts`                                  |
| Formulas in downloads           | Made harmless in every export                                                                                                   | `imports.test.ts`, `reconciliation.test.ts`                       |
| Sign-in, reset and sessions     | Guessing, repeated codes, expired links, 20 idle minutes, 8 hours, removal of a role                                            | `security.test.ts`, `session.spec.ts`, `account.spec.ts`          |
| Payment notices                 | Forged, changed, old, repeated and lost ones                                                                                    | `posting.test.ts`                                                 |
| The same money twice            | Ten copies at once, two payments at once, a worker killed in the middle of 290 renewals                                         | `posting.test.ts`, [recovery rehearsal](evidence/p36/recovery.md) |
| Secrets and data in the browser | None in the files sent to browsers. Private pages are not kept by the browser. The sign-in cookie cannot be read by scripts     | `safety.spec.ts`                                                  |
| Rights of the running portal    | It cannot change tables, delete business records or edit the history                                                            | `database.test.ts`                                                |
| Packages                        | `npm audit`: 0 known vulnerabilities on 25 December 2026                                                                        | Also a step in CI, which has never run                            |

## What this computer cannot show

- **Encrypted connections:** the portal refuses to start on a server without `https`, and then marks its cookies as secure. No certificate exists to test.
- **Encryption of the database, files and backups:** depends on the host (D17, D19).
- **A real virus scanner, email service and payment provider** (D09, D18, D19).
- **A flood from many addresses at once.** The limits work per address and in one running program. The host should add its own limit in front.
- **Passkeys and a robot check on Join** were considered. Neither is needed for the first release. The reviewer may decide otherwise.

## For the privacy lead

Nothing below is decided. **No real record may be loaded before the privacy lead answers in writing (D21).** This list is not legal advice.

| Kind of personal data                            | Why the portal has it        | Who can see it                                             | How long: to decide                           |
| ------------------------------------------------ | ---------------------------- | ---------------------------------------------------------- | --------------------------------------------- |
| Name, email, sign-in details                     | To have an account           | The person; Membership for members                         | After an account closes                       |
| Phone, location, birthday, photo, biography      | Profile; directory by choice | The person. Other members only what the person shows (D05) | After membership ends                         |
| Application, credentials and their files         | To decide about membership   | The person and Membership                                  | For a declined application, and for the files |
| Chapter and Global IDs, status and their history | Membership records           | The person and Membership; Finance sees what it needs      | Whether history is kept for good              |
| Invoices, payments, receipts, bank transfers     | Dues and accounts            | The person and Finance; two approvers for transfers        | What the law on accounts requires             |
| Uploaded lists and earlier records               | To move old records          | The people who prepare and approve the file                | How soon the files are erased after the move  |
| Privacy choices and requests, messages           | To respect choices           | The person; Membership handles requests                    | With the account                              |
| Audit history: who did what, and when            | Security and accountability  | President, Secretary; technical entries for IT             | How long, and where the second copy is kept   |

- **Suppliers to approve, with their contract and country:** host and database (D17), email (D18), file storage and scanning (D19), payment provider (D09). None is chosen.
- **Who decides and who only processes:** we expect that ICF Nigeria decides, and that the developer and the suppliers act for it. The privacy lead must confirm.
- **People's rights:** a member can see and correct their profile and ask for a copy, a correction or removal in the portal. Who answers, and how fast, is not decided.
- **An incident:** the lead must say who informs the regulator and the people concerned, and within what time.
