# Contracts

How modules, the browser and outside services talk to each other. Everything here is built. What each environment refuses is in the
[settings](handover/settings.md). The exact names and types are in each module's `index.ts`, the only door to it.

## Commands and queries

- A **command** changes something. It validates input, authorises, checks ownership and state, then writes the change, audit
  event and jobs in one transaction. It returns an ID or a named business error.
- A **query** reads. It authorises first, selects only fields the person may see, and always has a page limit.
- Pages call queries on the server. Forms call commands through server actions. There is no general public API.
- HTTP routes exist only where a page or a server action cannot do it: see below. A test compares that list with the code.

| Module        | Owns                                                                   | Commands                                                                                                                                                                                                                                                                                                                                                                           | Queries and files                                                                                                                                                                    | Step            |
| ------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| identity      | Member, Chapter ID, Global evidence, profile, Chapter status           | Edit a profile, set and remove a photo; send, withdraw, assign, move and answer a privacy request; request, decide and withdraw a protected change; invite, cancel and answer an invitation; ask for an account, confirm and close that request; close a possible duplicate; activate if ready, renew if ready, lapse overdue                                                      | Member list, one member, own record, own profile, status requests, directory, privacy requests, account requests, renewal list, totals and measures. Files: unpaid list, member list | P13, P14, P16   |
| membership    | Application, import, earlier records                                   | Save a step, add and remove a document, submit, withdraw, assign, review a document, ask for information, decide; start, check, decide a row of, approve and cancel an import; ask for, decide and withdraw a register of earlier records                                                                                                                                          | Own application, application list, one application for review, totals, imports, earlier records. File: log of an import                                                              | P10 to P12, P23 |
| finance       | Fee schedule, invoice, payment, allocation, receipt, bank line, payout | Fees and renewal dates: save, send, withdraw, decide, stop. Invoices: preview, issue, void, confirm own dues, issue a group. Exemptions, payment plans, corrections, closures and explanations: ask, withdraw, decide. Payments: start, check, post, record money held. Transfers: import, assign, add evidence, propose and decide a match, mark a payout. Payouts: import, agree | Fees, invoices, own dues, payments and receipts, attempts, notices, accounts, transfers, payouts, differences, totals and measures. Files: payments, bank lines, invoices            | P15 to P21      |
| education     | Event, place, attendance, rule, eligibility, certificate               | Events: save, send, withdraw, decide, propose a change, cancel, discard. Places: register, ask as a guest, confirm, cancel. Attendance: preview and import a report, match, review rows, ask Zoom for a session. Rules, lists and designs: propose, withdraw, decide. Certificates: ask for a change, withdraw it, decide it, try again                                            | Events for the public, members and staff, attendance, eligibility, own and guest certificates, tasks, reports, totals and measures. Files: event totals, people of one event         | P26 to P30      |
| governance    | Staff access, minutes, decisions, handover, support access             | Access: request, decide, remove, review a removal, reset two steps, set up the first officers. Minutes: save, send, withdraw, decide, close to the Board. Decisions: record, link, end a link. Handover and support access: ask, decide, stop or end. Due handovers are carried out by the worker                                                                                  | Access overview, history, handovers, support access, minutes, decisions, approvals, totals. File: decision register                                                                  | P08, P31, P32   |
| notifications | Reminders, notices, inbox, member resources, failed jobs               | Notices: write, send for approval, decide, take back, cancel, send those that are due. Resources: add, decide, remove. Mark all as read. Try a failed job again                                                                                                                                                                                                                    | Inbox, notices, resources, jobs                                                                                                                                                      | P09, P16, P33   |
| website       | The words of the public pages                                          | Save and discard a draft, publish, restore an earlier version                                                                                                                                                                                                                                                                                                                      |
| reporting     | Nothing: it reads what other modules own                               | None                                                                                                                                                                                                                                                                                                                                                                               | The register of figures, the figures a person may read, measures. See [decision 24](decisions/0024-dashboards.md)                                                                    | P22             |

A module changes only the records it owns. To affect another, it calls that module's public command in the same transaction.
For example, posting a payment asks identity to check activation (`activateIfReady`); finance never sets a membership status itself. The worker
also looks every three minutes, for a condition that was met after the payment.

## HTTP endpoints

"Own pages" means that a request from another website is refused. "File" means a CSV made on request: it needs a reason, is recorded, and is never kept on the server.

| Endpoint                       | Who                                 | Contract                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`              | Anybody                             | 200 or 503 with `status` and `database`. No detail about a fault                                                                                                                                                       |
| `/api/auth/*`                  | Anybody                             | Managed by Better Auth. Registration is closed                                                                                                                                                                         |
| `GET /go`                      | Signed in                           | Redirects a person to their area, or with `next` to the member directory. Any other `next` is ignored                                                                                                                  |
| `GET /search/results`          | Anybody                             | Up to 50 public pages and events that match `q`, of 2 to 100 characters. The same answer for everybody: it reads no cookie. 400, or 429 after 120 a minute from one network                                            |
| `GET /api/session`             | Signed in                           | How long this session has left. 401 when it has ended                                                                                                                                                                  |
| `POST /api/session`            | Signed in                           | The person is active: the idle time starts again. Own pages. 401 or 403                                                                                                                                                |
| `POST /api/join`               | Anybody                             | A name and an email address. Own pages. The same 200 for every valid address                                                                                                                                           |
| `POST /api/activate`           | Anybody, then the link holder       | A name, an email address and two optional IDs, or the token from the email. Own pages, 2 KB at most. The same 200 for every valid request, and 400 for every bad link                                                  |
| `POST /api/support`            | Anybody                             | A name, an email address, a category, a subject and a message. Own pages, 16 KB at most, limited per visitor. 200 with a reference, 400 with the wrong fields, 403 while closed, or 429                                |
| `POST /api/contact`            | Anybody                             | A name, an email address, a category, a subject, a message and, if given, a telephone number. Own pages, 16 KB at most, limited per visitor. 200 with a reference, 400 with the wrong fields, 403 while closed, or 429 |
| `POST /api/email-change`       | Link holder                         | The token from the email. Own pages. 200 with the next address, or 400 for every bad link                                                                                                                              |
| `POST /api/events`             | Guests                              | `action` is `ask`, `confirm` or `cancel`. Own pages, 2 KB at most, limited per visitor. 200 with `done`, or a named problem with 400, 403, 404, 409 or 429                                                             |
| `GET /api/event-picture/[id]`  | Whoever may see the event           | A WebP picture. `?small` for the list, `?change` for a proposed one. 404 otherwise                                                                                                                                     |
| `POST /api/guest-certificate`  | Link holder                         | The token of the private link, in the body. The PDF, or the same 404 for every refusal                                                                                                                                 |
| `GET /api/certificate-sample`  | Education, and who approves designs | A PDF marked as a sample. Anybody else is sent away                                                                                                                                                                    |
| `GET /api/attendance-template` | Education                           | An empty CSV with the headings                                                                                                                                                                                         |
| `GET /api/photo/[id]`          | Current members, and the member     | A small copy of a photo, if that person appears in the directory. 404 otherwise                                                                                                                                        |
| `POST /api/files`              | Signed in                           | One file and its kind. Own pages. 201 with an ID, or a named problem                                                                                                                                                   |
| `GET /api/files/[id]`          | Whoever may see the record          | Needs a two-minute link for this session, and permission. Every refusal is the same 404                                                                                                                                |
| `POST /api/imports`            | Membership Director                 | File: the log of one import. Own pages                                                                                                                                                                                 |
| `POST /api/renewals`           | Membership Director                 | File: the unpaid list of one year. Own pages                                                                                                                                                                           |
| `POST /api/member-list`        | Membership Director                 | File: the member list of one status. Own pages                                                                                                                                                                         |
| `POST /api/finance-reports`    | Finance Director                    | File: payments, bank lines or invoices. Own pages                                                                                                                                                                      |
| `POST /api/education-reports`  | Education Director                  | File: event totals of a period, or the people of one event. Own pages                                                                                                                                                  |
| `POST /api/decision-register`  | Secretary                           | File: the decision register. Own pages, and the password and a code entered in the last 10 minutes                                                                                                                     |
| `POST /api/webhooks/payments`  | Payment provider                    | Signed notices. No body in any answer. See below                                                                                                                                                                       |

## Files and messages

- To attach a file: `POST /api/files`, then save the returned ID on your record in the same way as any other field. Add the record to the
  list in `src/platform/files/access.ts`. Without that, nobody can open the file.
- To send a message: `queueMessage(tx, { kind, to, about, key })`. `to` is a person, or `{ mailbox: 'membership' }` for a shared address held in the settings. The same `key` never makes a second message.
- To remove a file: `removeFile(tx, actorId, fileId, reason)`. It closes at once and is erased by a job.

## Webhooks

1. Read the raw body, 64 KB at most. Verify the signature and time before parsing. Refuse with 401 (or 413) and no detail. While payments are
   closed or there is no secret the answer is 503, so that the provider tries again.
2. Store the event under a unique provider key. If it is already stored, answer 200 and stop.
3. Queue processing in the same transaction and answer 200 quickly.
4. The worker asks the provider for the transaction and compares reference, status, amount and currency with our attempt.
5. Post once, or hold it for Finance. Never trust amounts or member details in the notice.

`checkPayment` is the only way to confirm an attempt and `postPayment` the only way to post one. The notice, the member's page, the
worker and Finance's "Check again" all use them, so their order does not matter.

## Transactions

- Isolation is PostgreSQL's default, Read Committed. Commands that check then write first lock the rows they depend on.
- Unique constraints are the final defence: one open role, one posting per provider transaction, one receipt per allocation.
- No outside call happens inside a transaction. Queue it instead.
- Handlers are repeatable: each uses a natural key, so a second run changes nothing.
- Money entries are only added. A correction is a new entry linked to the old one.
- The limit on allocations and refunds is checked at commit, so the steps of one refund may be written in any order.

These steps belong in one transaction, together with their audit event and jobs:

| Action                     | Written together                                                                | What makes a repeat harmless                                                  |
| -------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Send an application        | Version, agreements, application change, possible matches, messages             | One open application; a sent one answers with its reference                   |
| Decide an application      | Application change, message and, on approval, pending member, profile and claim | The starting status and the version on screen must be current                 |
| Commit an import           | Approval, member records or findings, an outcome for every row                  | One commit for each import; rows are sorted again and must be unchanged       |
| Approve a protected change | Approval, end of the old value, new value or merge, messages                    | One open request of each kind; the old value must be unchanged                |
| Save a profile             | New values, and which fields changed                                            | The values on screen must be current                                          |
| Answer a privacy request   | Answer, step, message                                                           | It is settled once                                                            |
| Confirm an account request | Confirmation, messages                                                          | The link works for a day; the same answer when repeated                       |
| Confirm a new email        | New address, end of all sessions, message to the old address                    | The link works once                                                           |
| Approve fees               | Approval, new version in force, last day of the old one, message                | The request on screen must be the open one                                    |
| Issue an invoice           | Lines, then status issued, message                                              | Preview must be current; one dues invoice for each member and year            |
| Void an invoice            | Status void with reason, message                                                | Only an issued invoice without money                                          |
| Activate a member          | Term, proof, status change, member access, message                              | One activation for each member, invoice and application                       |
| Confirm own dues           | Invoice, message                                                                | The dues on screen must be current; the same answer when repeated             |
| Start an online payment    | Attempt; the checkout is opened after the commit                                | One open attempt for each invoice; the same answer when repeated              |
| Check an attempt           | Answer of the provider                                                          | Read again under a lock; one answer, and a confirmed one is final             |
| Approve an exemption       | Approval, exemption posted, reminders cancelled, message                        | The balance must be what was asked                                            |
| Renew a member             | Term, proof, status change if lapsed, message                                   | One renewal for each invoice; settled in full                                 |
| Lapse a member             | Status change, message                                                          | Read again under a lock: nothing paid, no period today                        |
| Post a payment             | Payment, allocation, receipt number, message, job that updates the membership   | One payment for each attempt; provider and its reference are unique           |
| Take in a notice           | Event, job                                                                      | Provider and event key are unique                                             |
| Post an unclear transfer   | Payment, one allocation and receipt per approved line                           | A bank entry and a match post once                                            |
| Add a payout report        | Payout, its lines, links to payments                                            | One report, payout reference and line each count once; no payment is recorded |
| Agree a payout             | Bank line on the payout                                                         | A bank line belongs to one payout or payment                                  |
| Send a notice to members   | Status sent with both counts, one message for each person                       | Read again under a lock; one message for each notice and person               |
| Accept an explanation      | Decision, acceptance                                                            | One open explanation for each difference                                      |
| Refund                     | Adjustment posted, allocation reversed, any new allocation                      | An allocation is reversed once                                                |
| Issue certificates         | Certificate per approved item, notification                                     | One certificate per item                                                      |
| Change Chapter status      | Status change (updates the member), membership term if one starts               | The starting status must be current                                           |

## Errors

People see a plain message and, for faults, a reference. Logs hold the reference, internal IDs and error type. Business errors
have stable names, such as `invoice_already_paid`, so screens and tests do not depend on wording.
