# Contracts

How modules, the browser and outside services talk to each other. Items marked _planned_ do not exist yet and will be settled
in the step named.

## Commands and queries

- A **command** changes something. It validates input, authorises, checks ownership and state, then writes the change, audit
  event and jobs in one transaction. It returns an ID or a named business error.
- A **query** reads. It authorises first, selects only fields the person may see, and always has a page limit.
- Pages call queries on the server. Forms call commands through server actions. There is no general public API.
- HTTP routes exist only for sign-in, asking to join, the time left in a session, health, files and provider webhooks.

| Module        | Owns                                                            | Planned commands                                                                                                                                                                                                                                                                                                                              | Planned queries                                                                                                                                                                  | Step            |
| ------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| identity      | Member, Chapter ID, Global evidence, profile, Chapter status    | Built: edit profile, set and remove photo, send, withdraw, assign and answer a privacy request, request, decide and withdraw a protected change, invite, cancel and answer an invitation, activate if ready, renew if ready, lapse overdue                                                                                                    | Built: member list, one member, own record, own profile, status requests, directory search and entry, privacy requests, renewal list, unpaid export, member export, Board totals | P13, P14, P16   |
| membership    | Application, import, term                                       | Built: start, check, decide a row of, approve, cancel and export an import, save step, add and remove document, submit, reply, withdraw, assign, review document, request information, decide                                                                                                                                                 | Built: own application, application list, one application for review, totals for the Board, import list, one import                                                              | P10 to P12, P16 |
| finance       | Fee schedule, invoice, payment, allocation, receipt, settlement | Built: draft, send, withdraw, decide, copy and stop fees, preview, issue and void an invoice, draft, send, withdraw, decide and stop renewal dates, confirm own dues, issue a group, request, withdraw and decide an exemption. start an online payment, check an attempt. Planned: post verified payment, propose and approve match, reverse | Built: fees, invoices, own invoices, next dues, own renewal, renewal dates, exemptions, own payments, attempts. ledger, exceptions, reconciliation, exports, Board totals        | P15, P17 to P21 |
| education     | Event, registration, attendance, certificate                    | publish, register, import attendance, submit and approve list, issue, withdraw                                                                                                                                                                                                                                                                | calendar, attendance review, own certificates                                                                                                                                    | P26 to P30      |
| governance    | Minutes, decisions, handover                                    | Built: save, send, withdraw and decide minutes, also in place of the President, close them to the Board, record a decision, join it to an approval, export the register, ask for, decide, stop and carry out a handover, ask for, decide, end and use support access                                                                          | Built: handovers, support access, minutes, shared minutes, decisions, approvals, decisions about a record                                                                        | P31 to P33      |
| notifications | Templates, reminders, notices, member resources                 | Built: write, send for approval, decide, take back and cancel a notice, send those that are due, add, decide and remove a resource                                                                                                                                                                                                            | delivery status                                                                                                                                                                  | P16, P33        |
| reporting     | Nothing: it reads what other modules own                        | None                                                                                                                                                                                                                                                                                                                                          | Built: the register of figures, the figures a person may read, measures. See [decision 24](decisions/0024-dashboards.md)                                                         | P22             |

A module changes only the records it owns. To affect another, it calls that module's public command in the same transaction.
For example, posting a payment asks identity to check activation (`activateIfReady`); finance never sets a membership status itself. The worker
also looks every three minutes, for a condition that was met after the payment.

## HTTP endpoints

| Endpoint                      | State  | Contract                                                                                                                 |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/health`             | Exists | 200 or 503 with `status` and `database`. No detail about a fault                                                         |
| `/api/auth/*`                 | Exists | Managed by Better Auth. Registration is closed                                                                           |
| `GET /go`                     | Exists | Redirects a signed-in person to their area                                                                               |
| `POST /api/webhooks/payments` | Exists | Signed notices from the payment provider. No body in any answer. See below                                               |
| `POST /api/join`              | Exists | An email address, from our own pages only. The same 200 for every valid address                                          |
| `POST /api/email-change`      | Exists | The token from the email, from our own pages only. 200 with the next address, or 400 for every bad link                  |
| `GET /api/photo/[id]`         | Exists | A small copy of a member's photo, for that member and for current members if they appear in the directory. 404 otherwise |
| `POST /api/files`             | Exists | One file and its kind, from our own pages only. 201 with an ID, or a named problem                                       |
| `POST /api/imports`           | Exists | The log of one import as CSV, with a reason, from our own pages only. Membership Director                                |
| `POST /api/renewals`          | Exists | The unpaid list of one year as CSV, with a reason, from our own pages only. Membership Director                          |
| `POST /api/member-list`       | Exists | The member list of one status as CSV, with a reason, from our own pages only. Membership Director                        |
| `POST /api/finance-reports`   | Exists | Payments, bank lines or invoices as CSV, with a reason, from our own pages only. Finance Director                        |
| `POST /api/education-reports` | Exists | Event totals of a period, or the people of one event, as CSV, with a reason, from our own pages only. Education Director |
| `GET /api/files/{id}`         | Exists | Needs a two-minute link for this session, and permission. Every refusal is the same 404                                  |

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
