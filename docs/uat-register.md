# UAT register

Made by `npm run uat`. Do not edit it by hand: change the files in `tests/uat` and run the command again.

**This is a rehearsal by the developer, with invented data, a practice payment provider and a practice Zoom, on one computer.**
It is not acceptance. No ICF owner has performed a case, so every row says "Not run" under Owner acceptance, and neither
release is approved. How owners accept a case is in [uat.md](uat.md).

| Developer run  | All cases | Release 1A | Release 1B |
| -------------- | --------- | ---------- | ---------- |
| Passed         | 84        | 69         | 15         |
| Failed         | 0         | 0          | 0          |
| Blocked        | 18        | 15         | 3          |
| Needs a person | 5         | 4          | 1          |
| Not run        | 0         | 0          | 0          |

- Run on: 2026-12-27T20:12:04.803Z
- Build: commit `8f606d2` with changes that were not committed yet, source fingerprint `0a939feea2ccf416`
- Tests of this run: 2302 passed, 0 failed, 7 skipped
- Blocking, open: 0
- Failed tests that no failed case shows, counted as blocking: none
- Evidence: [each test with its result](evidence/p36/results.json)

- "Passed": every test named for the case ran and passed. If one was missing or skipped, the case says "Not run".
- "Blocked": nobody can perform it until ICF Nigeria decides or supplies something.
- "Needs a person": it is ready, and only a person can judge it. No test stands in for them.

## Every requirement

What the developer’s run shows for each requirement. Acceptance is in [traceability.csv](traceability.csv), and is "Not run" for all of them.

| Requirement | What it is                                                                                                                 | Release | Developer run                             | Cases                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| MEM-01      | Online application with profile, credentials, documents and verified email                                                 | 1A      | Passed                                    | UAT-1A-01, UAT-1A-28, UAT-1A-83                                                                              |
| MEM-02      | New application alerts Membership by email and in a work queue                                                             | 1A      | Passed                                    | UAT-1A-01                                                                                                    |
| MEM-03      | Eligibility review: approve, decline or request information, with a reason                                                 | 1A      | Passed                                    | UAT-1A-02, UAT-1A-83                                                                                         |
| MEM-04      | Activate only when approved, paid and all agreed conditions are met; then send receipt and welcome                         | 1A      | Passed                                    | UAT-1A-02, UAT-1A-03, UAT-1A-28                                                                              |
| MEM-05      | Permanent, unique Chapter ID, unchanged by tier, credential, renewal or Global changes                                     | 1A      | Passed, part blocked                      | UAT-1A-03, UAT-1A-04, UAT-1A-06, UAT-1A-28, UAT-1A-29, UAT-1A-30, UAT-1A-84                                  |
| MEM-06      | Optional Global ID, unique once verified; eligible members without one keep their Chapter ID                               | 1A      | Passed                                    | UAT-1A-03, UAT-1A-04, UAT-1A-28                                                                              |
| MEM-07      | Import dated Global reports to a holding area; compare validity, ID and eligibility; never overwrite local records         | 1A      | Passed                                    | UAT-1A-31                                                                                                    |
| MEM-08      | Review queue for missing, unmatched, conflicting or duplicate identities; no merge on name or email alone                  | 1A      | Passed                                    | UAT-1A-05, UAT-1A-29, UAT-1A-84                                                                              |
| MEM-09      | Separate Global status, Chapter status and billing status, with history                                                    | 1A      | Passed                                    | UAT-1A-32                                                                                                    |
| MEM-10      | Correct tier and dues proposed from approved rules and verified evidence                                                   | 1A      | Passed                                    | UAT-1A-04, UAT-1A-07, UAT-1A-29                                                                              |
| MEM-11      | Self-service renewal showing status, dues, balance and renewal date                                                        | 1A      | Passed                                    | UAT-1A-06, UAT-1A-20, UAT-1A-29, UAT-1A-77                                                                   |
| MEM-12      | Renewal reminders that stop after payment or approved exemption                                                            | 1A      | Passed                                    | UAT-1A-20, UAT-1A-69                                                                                         |
| MEM-13      | Self-service edits to contact details, photo, biography, niche, LinkedIn and location                                      | 1A      | Passed                                    | UAT-1A-33                                                                                                    |
| MEM-14      | Changes to credentials, Global affiliation, eligibility or tier need Membership approval                                   | 1A      | Passed                                    | UAT-1A-04, UAT-1A-33                                                                                         |
| MEM-15      | Member-only directory of approved professional details with contact privacy                                                | 1A      | Passed                                    | UAT-1A-34                                                                                                    |
| MEM-16      | Membership dashboard: outstanding dues, status, renewals, applications, growth                                             | 1A      | Passed                                    | UAT-1A-35                                                                                                    |
| MEM-17      | Targeted export of unpaid members for follow-up, including WhatsApp checks                                                 | 1A      | Passed                                    | UAT-1A-06                                                                                                    |
| MEM-18      | Progressive completion of incomplete legacy profiles                                                                       | 1A      | Passed                                    | UAT-1A-37                                                                                                    |
| MEM-19      | Access to relevant member resources                                                                                        | 1B      | Passed, part blocked                      | UAT-1B-15, UAT-1B-16, UAT-1B-18                                                                              |
| FIN-01      | Versioned, approved fee schedule                                                                                           | 1A      | Passed                                    | UAT-1A-07                                                                                                    |
| FIN-02      | Unchangeable invoice with rate, year, currency, amount and unique reference                                                | 1A      | Passed                                    | UAT-1A-28, UAT-1A-38                                                                                         |
| FIN-03      | Configurable, itemised payment purposes besides dues                                                                       | 1A      | Passed                                    | UAT-1A-39                                                                                                    |
| FIN-04      | Beneficiary, payer or company, purpose and instalment status on every payment; correct balance shown                       | 1A      | Passed                                    | UAT-1A-11                                                                                                    |
| FIN-05      | Server-side gateway confirmation checked against invoice, reference, amount and currency                                   | 1A      | Passed, part blocked                      | UAT-1A-07, UAT-1A-08, UAT-1A-10, UAT-1A-21, UAT-1A-28, UAT-1A-29                                             |
| FIN-06      | Each transaction posts once; duplicate, late or mismatched notices are flagged                                             | 1A      | Passed, part blocked                      | UAT-1A-08, UAT-1A-10, UAT-1A-21, UAT-1A-25, UAT-1A-56                                                        |
| FIN-07      | Part payments and incorrect amounts follow approved rules                                                                  | 1A      | Passed                                    | UAT-1A-09                                                                                                    |
| FIN-08      | Unidentified transfers queued, matched with evidence, then approved by the Finance Director and President                  | 1A      | Passed                                    | UAT-1A-11, UAT-1A-12                                                                                         |
| FIN-09      | Refunds, chargebacks and reversals as separate approved entries linked to the original                                     | 1A      | Passed                                    | UAT-1A-40                                                                                                    |
| FIN-10      | Receipt for each verified payment, distinct from bank settlement                                                           | 1A      | Passed                                    | UAT-1A-06, UAT-1A-11, UAT-1A-13, UAT-1A-28, UAT-1A-29                                                        |
| FIN-11      | Import settlements and bank statements; match gross, deductions, net, reference and date                                   | 1A      | Passed                                    | UAT-1A-13                                                                                                    |
| FIN-12      | Searchable payment list and export with every field in §5                                                                  | 1A      | Passed                                    | UAT-1A-13                                                                                                    |
| FIN-13      | Bank entries enriched through a common reference; bank narration tested, not promised                                      | 1A      | Passed                                    | UAT-1A-12                                                                                                    |
| FIN-14      | Finance dashboard: dues, balances, failed payments and exceptions                                                          | 1A      | Passed                                    | UAT-1A-35                                                                                                    |
| EDU-01      | Draft events with host, times, registration, attendance rules and certificate template; publish after approval             | 1B      | Passed, part blocked                      | UAT-1B-01, UAT-1B-17                                                                                         |
| EDU-02      | Event calendar with visibility set by policy                                                                               | 1B      | Passed, part blocked                      | UAT-1B-01, UAT-1B-17                                                                                         |
| EDU-03      | Registration with Chapter ID and verified email; approved non-members; confirmation and joining details                    | 1B      | Passed, part blocked                      | UAT-1B-02, UAT-1B-17                                                                                         |
| EDU-04      | Keep Zoom identifiers; automate creation or registration only where the account supports it; show failed syncs             | 1B      | Passed, part blocked                      | UAT-1B-03, UAT-1B-04                                                                                         |
| EDU-05      | Attendance import by approved integration or controlled CSV                                                                | 1B      | Passed, part blocked                      | UAT-1B-04, UAT-1B-05                                                                                         |
| EDU-06      | Match attendance; combine repeat joins fairly; send mismatches to review                                                   | 1B      | Passed                                    | UAT-1B-06                                                                                                    |
| EDU-07      | Eligibility from the approved threshold, exceptions with reasons, then approval of the batch                               | 1B      | Passed, part blocked                      | UAT-1B-07, UAT-1B-17                                                                                         |
| EDU-08      | Branded certificate with unique ID, delivered securely and kept in the member's dashboard                                  | 1B      | Passed, part blocked                      | UAT-1B-08, UAT-1B-09, UAT-1B-17                                                                              |
| EDU-09      | Controlled certificate correction, reissue and revocation                                                                  | 1B      | Passed, part blocked                      | UAT-1B-08, UAT-1B-17                                                                                         |
| EDU-10      | Reports for registration, attendance, eligibility and issued certificates                                                  | 1B      | Passed, part needs a person               | UAT-1B-08, UAT-1B-11, UAT-1B-19                                                                              |
| EDU-11      | Never infer or award continuing coach education (CCE) credit automatically                                                 | 1B      | Passed, part blocked                      | UAT-1B-10, UAT-1B-17                                                                                         |
| GOV-01      | Essential Board totals: growth, active and lapsed, backlog, dues, balances, exceptions                                     | 1A      | Passed                                    | UAT-1A-36                                                                                                    |
| GOV-02      | Board totals for event participation and certificate completion                                                            | 1B      | Passed                                    | UAT-1B-11, UAT-1B-15                                                                                         |
| GOV-03      | Restricted minutes register with date, owner, status and version                                                           | 1B      | Passed, part blocked, part needs a person | UAT-1B-12, UAT-1B-18, UAT-1B-19                                                                              |
| GOV-04      | Decision register for membership and other approvals                                                                       | 1B      | Passed, part blocked                      | UAT-1B-13, UAT-1B-18                                                                                         |
| GOV-05      | Approve and revoke staff access, ending sessions at once                                                                   | 1A      | Passed                                    | UAT-1A-17, UAT-1B-14                                                                                         |
| GOV-06      | Leadership handover: new individual accounts, transferred cases, preserved history                                         | 1B      | Passed, part blocked, part needs a person | UAT-1B-14, UAT-1B-18, UAT-1B-19                                                                              |
| SEC-01      | Individual accounts, verified email, strong reset, secure sessions, rate limits, two-step verification for staff and Board | 1A      | Passed                                    | UAT-1A-16, UAT-1A-17, UAT-1A-25, UAT-1A-26, UAT-1A-66, UAT-1A-83, UAT-1A-84, UAT-1A-85, UAT-1A-86            |
| SEC-02      | Least privilege enforced on the server for pages, data, files, exports and approvals                                       | 1A      | Passed                                    | UAT-1A-14, UAT-1A-26, UAT-1A-67, UAT-1A-84                                                                   |
| SEC-03      | Protected audit of access, exports, roles, decisions, edits, payments and certificates                                     | 1A      | Passed                                    | UAT-1A-41                                                                                                    |
| SEC-04      | Encrypted transport, suitable encryption for stored sensitive data, protected secrets                                      | 1A      | Passed, part blocked                      | UAT-1A-42, UAT-1A-43, UAT-1A-70, UAT-1A-72, UAT-1A-73, UAT-1A-85                                             |
| SEC-05      | Exports limited by role and recorded                                                                                       | 1A      | Passed                                    | UAT-1A-14, UAT-1A-67                                                                                         |
| SEC-06      | No card details stored; gateway-hosted checkout; payment secrets never sent to the browser                                 | 1A      | Passed                                    | UAT-1A-26, UAT-1A-66                                                                                         |
| SEC-07      | Private files restricted by role, type-checked and scanned before use                                                      | 1A      | Passed, part blocked                      | UAT-1A-15, UAT-1A-43                                                                                         |
| SEC-08      | Privacy notice, purposes, access and retention rules, corrections and data rights                                          | 1A      | Passed, part blocked                      | UAT-1A-44, UAT-1A-45, UAT-1A-88                                                                              |
| SEC-09      | Agreed controller and processor roles, vendor contracts and hosting location                                               | 1A      | Blocked                                   | UAT-1A-46                                                                                                    |
| MIG-01      | Inventory sources, owners, completeness and lawful handling; begin with an anonymised sample                               | 1A      | Passed, part blocked                      | UAT-1A-47, UAT-1A-48                                                                                         |
| MIG-02      | Map and clean fields; keep existing references; never invent records or dues                                               | 1A      | Passed                                    | UAT-1A-37, UAT-1A-47                                                                                         |
| MIG-03      | Repeatable dry run with counts, rejects, totals by period, file version and merge log                                      | 1A      | Passed, part blocked                      | UAT-1A-47, UAT-1A-48                                                                                         |
| MIG-04      | Approved migration: backup, IDs, invitations, protected snapshot, final update and old system read-only                    | 1A      | Passed, part blocked                      | UAT-1A-49, UAT-1A-57, UAT-1A-74, UAT-1A-75, UAT-1A-76, UAT-1A-77, UAT-1A-78, UAT-1A-79, UAT-1A-80, UAT-1A-84 |
| MIG-05      | January continuity: current renewal channel plus an interim register with unique references                                | 1A      | Passed, part blocked                      | UAT-1A-19, UAT-1A-20, UAT-1A-24                                                                              |
| MIG-06      | Import the interim register at cutover; reconcile and mark receipts already issued                                         | 1A      | Passed, part blocked                      | UAT-1A-19, UAT-1A-20, UAT-1A-24, UAT-1A-75, UAT-1A-78, UAT-1A-80                                             |
| UX-01       | Responsive on phone and desktop, keyboard usable, readable contrast, clear errors                                          | 1A      | Passed, part needs a person               | UAT-1A-27, UAT-1A-51, UAT-1A-83, UAT-1A-86, UAT-1A-87                                                        |
| UX-02       | Usable on slow connections                                                                                                 | 1A      | Passed, part needs a person               | UAT-1A-27, UAT-1A-51                                                                                         |
| UX-03       | Visual match with the public website and approved brand                                                                    | 1A      | Needs a person                            | UAT-1A-50                                                                                                    |
| UX-04       | Join, Renew, Member Login and event links from the public website, without copying member data                             | 1A      | Passed                                    | UAT-1A-52, UAT-1A-83                                                                                         |
| UX-05       | Separate member, staff and Board workspaces with clear next actions                                                        | 1A      | Passed                                    | UAT-1A-53                                                                                                    |
| OPS-01      | Separate development, staging and live environments, secrets and roles                                                     | 1A      | Passed, part blocked                      | UAT-1A-42, UAT-1A-43, UAT-1A-72, UAT-1A-73, UAT-1A-85                                                        |
| OPS-02      | Infrastructure and website assessment before hosting is chosen                                                             | 1A      | Needs a person                            | UAT-1A-54                                                                                                    |
| OPS-03      | Encrypted scheduled backups, agreed recovery targets and a successful restore                                              | 1A      | Passed, part blocked                      | UAT-1A-23, UAT-1A-57, UAT-1A-70, UAT-1A-75                                                                   |
| OPS-04      | Alerts for errors, failed jobs, payment mismatch, late notifications, integrations and backups                             | 1A      | Passed, part blocked                      | UAT-1A-55, UAT-1A-71                                                                                         |
| OPS-05      | Reliable background jobs and transactional email                                                                           | 1A      | Passed, part blocked                      | UAT-1A-18, UAT-1A-22, UAT-1A-56, UAT-1A-68, UAT-1A-71, UAT-1A-85                                             |
| OPS-06      | Named incident contact, escalation, rollback and support targets; payment outage drill                                     | 1A      | Passed, part blocked                      | UAT-1A-56, UAT-1A-57, UAT-1A-58, UAT-1A-74, UAT-1A-76, UAT-1A-79                                             |
| OPS-07      | Expected user volume confirmed and tested                                                                                  | 1A      | Passed, part blocked                      | UAT-1A-59, UAT-1A-60                                                                                         |
| OPS-08      | Agreed acceptance suite passes with no release-blocking defect                                                             | 1A, 1B  | Passed, part needs a person               | UAT-1A-61, UAT-1A-62, UAT-1A-82                                                                              |
| OPS-09      | Formal sign-off by each owner, a qualified IT reviewer and the Board or its delegate                                       | 1A, 1B  | Passed, part needs a person               | UAT-1A-61, UAT-1A-62, UAT-1A-82                                                                              |
| OPS-10      | Baselines before launch and measures after the first renewal cycle and webinar                                             | 1A, 1B  | Passed, part blocked                      | UAT-1A-63, UAT-1A-64                                                                                         |
| OPS-11      | Guides, role training, technical handover and support arrangements                                                         | 1A, 1B  | Passed, part blocked                      | UAT-1A-58, UAT-1A-65, UAT-1A-81, UAT-1A-87                                                                   |

## Cases

| Test ID   | Requirements                                           | Case                                                                                                     | Expected                                                                                                                                                                        | Observed by the developer                                                                                                                                                             | Developer run  | Open defect | Who must act                                               | Accepted by         | Owner acceptance |
| --------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------- | ---------------------------------------------------------- | ------------------- | ---------------- |
| UAT-1A-01 | MEM-01, MEM-02                                         | **Joining.** A new application alerts Membership                                                         | One application, one confirmation and one alert. It appears in the Membership queue                                                                                             | One application was kept, with one confirmation and one alert, and it was in the queue                                                                                                | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-02 | MEM-03, MEM-04                                         | **Joining.** Membership asks for more information, then decides                                          | The question and the answer are kept with person, time and reason. Only the Director can approve                                                                                | Every step was kept with its person, time and reason. Support was refused                                                                                                             | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-03 | MEM-04, MEM-05, MEM-06                                 | **Joining.** An approved member without a Global ID is activated and keeps the Chapter ID                | Active only after the whole of the dues is settled. One Chapter ID, the same in both years                                                                                      | The person became active once, after the last payment, and had the same Chapter ID after renewal                                                                                      | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-04 | MEM-05, MEM-06, MEM-10, MEM-14                         | **Identity.** A verified Global ID changes the tier, not the Chapter ID                                  | The next dues follow the new tier. The Chapter ID, the history and the first invoice stay as they were                                                                          | The invented dues went from 200.00 to 100.00. The Chapter ID, history and first invoice did not change                                                                                | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-05 | MEM-08                                                 | **Identity.** A possible duplicate is held for a person to decide                                        | Both are held. Neither record changes and nothing is joined automatically                                                                                                       | Both were held with the reason shown. No record changed                                                                                                                               | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-06 | MEM-05, MEM-11, MEM-17, FIN-10                         | **Renewal.** A member renews, from the start of the year to the receipt                                  | One invoice and one new period with the same Chapter ID. The person leaves the unpaid list                                                                                      | One invoice, one new period, the same Chapter ID, and no longer on the unpaid list                                                                                                    | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-07 | MEM-10, FIN-01, FIN-05                                 | **Renewal.** A wrong fee or a wrong amount is refused                                                    | No invoice comes of a wrong fee. Money that does not match is held for Finance and settles nothing                                                                              | Each wrong fee was refused. Each wrong amount was held and the invoice stayed unpaid                                                                                                  | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-08 | FIN-05, FIN-06                                         | **Payments.** A failed or pending payment settles nothing                                                | The return page settles nothing. Only the answer of the provider does, and a late payment is still noticed                                                                      | Nothing was settled before the provider answered. The late payment was noticed                                                                                                        | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-09 | FIN-07                                                 | **Payments.** A part payment needs an agreed plan and leaves the exact balance                           | Refused without a plan. With one, the balance is right to the kobo after each part                                                                                              | Refused without a plan. Every balance was exact                                                                                                                                       | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-10 | FIN-05, FIN-06                                         | **Payments.** The same signed notice counts once, and a forged one never                                 | One payment and one receipt. Nothing of a forged notice is kept                                                                                                                 | One payment and one receipt after all copies. The forged ones were refused                                                                                                            | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-11 | FIN-04, FIN-08, FIN-10                                 | **Transfers.** One company transfer pays for several members after two approvals                         | Nothing counts after one approval. After two, each member has their own share and receipt                                                                                       | Nothing counted after one approval. After two, each member had a share and a receipt                                                                                                  | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-12 | FIN-08, FIN-13                                         | **Transfers.** A transfer that nobody recognises counts for nobody                                       | It stays in the list of money without an owner and changes no balance                                                                                                           | It stayed in the list, and every balance was the same with and without it                                                                                                             | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-13 | FIN-10, FIN-11, FIN-12                                 | **Reconciliation.** A sample month agrees with the figures worked out by hand                            | Received 7,002.00, refunded 500.50, fees 45.02, unknown 700.00, in the bank 7,156.48, still owed 1,001.00                                                                       | Every figure was the same, to the kobo, in all five places                                                                                                                            | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-14 | SEC-02, SEC-05                                         | **Security.** Each role reaches only its own pages, records and downloads                                | Everything that is not granted is refused on the server                                                                                                                         | Every page, record and download that was not granted was refused                                                                                                                      | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-15 | SEC-07                                                 | **Security.** Private files open only to the right people                                                | Only the owner and the staff who need it can open it. The unsafe file is erased                                                                                                 | Everyone else was refused, and the unsafe file was erased                                                                                                                             | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-16 | SEC-01                                                 | **Security.** Staff need a second step to sign in                                                        | No staff page opens without it. A code or a backup code works once                                                                                                              | Staff pages stayed closed until it was set up. Used codes were refused                                                                                                                | Passed         | Major       |                                                            | IT reviewer         | Not run          |
| UAT-1A-17 | GOV-05, SEC-01                                         | **Security.** Access that is taken away stops at once, also in an open browser                           | The next click is refused and every session of that person has ended                                                                                                            | The next click was refused, and no session was left                                                                                                                                   | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-18 | OPS-05                                                 | **Messages.** An email that fails is tried again and arrives once                                        | It is tried again and sent once. One that fails for good waits for the super admin, with a reason to retry                                                                      | One copy was sent in each case. The failed one waited for the super admin                                                                                                             | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-19 | MIG-05, MIG-06                                         | **January register.** The January register is added once, after both directors approve                   | Nothing is added after one approval. After two, everything is added together and the member sees their old receipt number. The second time is refused                           | Nothing was added after one approval. After two, all of it was, and the member saw the old receipt number. The second time was refused                                                | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-20 | MEM-11, MEM-12, MIG-05, MIG-06                         | **January register.** Nobody in the January register is billed twice                                     | No second invoice, reminder or unpaid line. The bank lines cannot be counted again                                                                                              | None was made, and the bank lines were marked as part of the January register                                                                                                         | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-21 | FIN-05, FIN-06                                         | **Payments.** A payment through the test mode of the real provider                                       | The same results as with the practice provider                                                                                                                                  | Test access to the payment provider has not been given (D09). A practice provider was used in every other case                                                                        | Blocked        | None        | Board and Finance Director                                 | Finance Director    | Not run          |
| UAT-1A-22 | OPS-05                                                 | **Messages.** A real email reaches a real mailbox                                                        | Each arrives once, is readable, and is not marked as spam                                                                                                                       | No email service or sending address has been chosen (D18)                                                                                                                             | Blocked        | None        | Board, on the advice of the IT reviewer                    | IT reviewer         | Not run          |
| UAT-1A-23 | OPS-03                                                 | **Recovery.** A backup of staging is restored in time                                                    | Records and private files are complete, within the agreed time                                                                                                                  | There is no staging server and no agreed recovery time (D17, D20). A restore on the development computer is in docs/evidence/p36/recovery.md                                          | Blocked        | None        | Board, on the advice of the IT reviewer                    | IT reviewer         | Not run          |
| UAT-1A-24 | MIG-05, MIG-06                                         | **January register.** The real January register agrees with the bank                                     | The totals agree, or each difference is explained in writing                                                                                                                    | The register does not exist yet (D01), and real records may be used only in the authorised migration (P38)                                                                            | Blocked        | None        | Board, then both directors                                 | Finance Director    | Not run          |
| UAT-1A-25 | FIN-06, SEC-01                                         | **Security.** A flood of forged payment notices cannot stop the real ones                                | Every signed notice of the provider is taken. The other address must wait. The real payment is still recorded once                                                              | All 200 were taken, the other address had to wait, and the worker recorded the payment once                                                                                           | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-26 | SEC-01, SEC-02, SEC-06                                 | **Security.** Hostile requests change nothing and reveal nothing                                         | Each is refused or shown as plain text, with no detail of the server and no secret                                                                                              | Nothing changed, nothing ran, and no secret or server detail was found                                                                                                                | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-27 | UX-01, UX-02                                           | **Usability.** The portal works on a phone, by keyboard and on a slow connection                         | Nothing is cut off, everything can be reached and seen, and each page opens                                                                                                     | Nothing stuck out, every control was reached with a visible focus, and each page opened. The times are in docs/evidence/p25/usability.md                                              | Passed         | Minor       |                                                            | IT reviewer         | Not run          |
| UAT-1A-28 | MEM-01, MEM-04, MEM-05, MEM-06, FIN-02, FIN-05, FIN-10 | **Joining.** A new person without a Global ID goes from the application to an active membership          | No member page opens before the provider confirmed the payment. Then the person is active, with a receipt and the same Chapter ID                                               | The person stayed pending until the payment was confirmed, then became active with a receipt. The Chapter ID was put in by hand for the test, because its format is not decided (D06) | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-29 | MEM-05, MEM-08, MEM-10, MEM-11, FIN-05, FIN-10         | **Renewal.** An existing member with a verified Global ID claims the record, renews and pays             | One renewed membership with its receipt, and the Chapter ID that the member had before                                                                                          | The membership was renewed once after the payment, with a receipt and the same Chapter ID                                                                                             | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-30 | MEM-05                                                 | **Joining.** A new member gets a Chapter ID in the approved format                                       | One number in the approved format, never used before                                                                                                                            | The format, and who gets a number, are not decided (D06). The portal gives none by itself, so no new person can become active yet                                                     | Blocked        | None        | Membership Director and IT                                 | Membership Director | Not run          |
| UAT-1A-31 | MEM-07                                                 | **Imports.** A report of ICF Global is held for review and changes nothing by itself                     | The second time changes nothing. A changed date waits for a person. An older report is ignored                                                                                  | Nothing changed the second time, and the changed date waited for a person                                                                                                             | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-32 | MEM-09                                                 | **Membership.** ICF Global status, Chapter status and dues are three separate things                     | Valid with ICF Global, lapsed with the Chapter and dues outstanding, side by side. Paying changes the last two only                                                             | The three were shown apart, before and after paying                                                                                                                                   | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-33 | MEM-13, MEM-14                                         | **Profile.** A member keeps their own profile up to date                                                 | Ordinary details change at once. Protected ones do not, and a new name waits for the Director                                                                                   | Ordinary details changed at once, protected ones never did, and the name waited                                                                                                       | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-34 | MEM-15                                                 | **Directory.** Members find each other, and hidden details never leave the server                        | Only current members can search. What is hidden is not in the answer                                                                                                            | Lapsed members and visitors were refused. No hidden detail was in any answer                                                                                                          | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-35 | MEM-16, FIN-14                                         | **Dashboards.** Every figure for Membership and Finance equals the records behind it                     | Each figure, its list and its file agree                                                                                                                                        | All agreed, to the kobo                                                                                                                                                               | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-36 | GOV-01                                                 | **Dashboards.** The Board sees totals and nothing about a person                                         | Totals only. Every way to a record is refused                                                                                                                                   | Totals only, and every try was refused                                                                                                                                                | Passed         | None        |                                                            | President           | Not run          |
| UAT-1A-37 | MEM-18, MIG-02                                         | **Membership.** An imported member is asked for what is missing, and nothing is made up                  | The member sees what to complete. Empty details stay empty                                                                                                                      | The missing details were listed, and none was filled in                                                                                                                               | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-38 | FIN-02                                                 | **Invoices.** An issued invoice never changes when the fees change                                       | The invoice stays as it was. A mistake is voided and replaced, and both stay on record                                                                                          | The invoice did not change. The voided one and its replacement were both there                                                                                                        | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-39 | FIN-03                                                 | **Invoices.** Paying for something other than dues never starts a membership                             | Paid, itemised, and the membership is as before                                                                                                                                 | The membership did not change                                                                                                                                                         | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-40 | FIN-09                                                 | **Payments.** A refund or a chargeback is an entry of its own                                            | The balance is right again. The first payment is still there, unchanged                                                                                                         | Every balance was exact, and the first payment never changed                                                                                                                          | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-41 | SEC-03                                                 | **Audit.** Important actions leave a trace that nobody can change                                        | Each says who, when, what and why. Every try to change it fails                                                                                                                 | Each was recorded. Every change was refused by the database                                                                                                                           | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-42 | SEC-04, OPS-01                                         | **Security.** The portal refuses to start on a server with unsafe settings                               | It does not start, and names the setting without its value                                                                                                                      | It never started, and no value was printed                                                                                                                                            | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-43 | SEC-04, SEC-07, OPS-01                                 | **Security.** Connections, records, files and backups are encrypted on the real server                   | Everything is encrypted. The staging secret fails                                                                                                                               | No host, storage or scanner is chosen (D17, D19)                                                                                                                                      | Blocked        | None        | Board, on the advice of the IT reviewer                    | IT reviewer         | Not run          |
| UAT-1A-44 | SEC-08                                                 | **Privacy.** A privacy request is logged, assigned and answered                                          | The person sees the answer, not the notes. Nobody handles their own request                                                                                                     | The answer was shown, the notes were not, and own requests were refused                                                                                                               | Passed         | None        |                                                            | Privacy lead        | Not run          |
| UAT-1A-45 | SEC-08                                                 | **Privacy.** The privacy notice and the time that records are kept follow approved rules                 | The approved words are shown, and the approved rule is followed                                                                                                                 | There is no privacy lead, no approved notice and no approved period (D21). The portal shows a labelled placeholder and deletes nothing by a schedule                                  | Blocked        | None        | Board, then the privacy lead                               | Privacy lead        | Not run          |
| UAT-1A-46 | SEC-09                                                 | **Privacy.** Each supplier that holds personal data has a recorded decision                              | Every supplier has one, before real data is used                                                                                                                                | No supplier is chosen, and nobody may decide yet (D17, D21). A checklist is in docs/privacy.md                                                                                        | Blocked        | None        | Board and the privacy lead                                 | Privacy lead        | Not run          |
| UAT-1A-47 | MIG-01, MIG-02, MIG-03                                 | **Migration.** A dry run is repeatable, and every difference is explained                                | The same result both times. Every row and amount is accounted for, and nothing is made up                                                                                       | Both runs were identical, and every row and amount was accounted for                                                                                                                  | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-48 | MIG-01, MIG-03                                         | **Migration.** A dry run with approved, anonymous samples of the real files                              | Every source has an owner and a list of fields, and the totals agree                                                                                                            | No sample was approved, and there is no staging server (D04, D17, D21)                                                                                                                | Blocked        | None        | Membership Director, Finance Director and the privacy lead | Membership Director | Not run          |
| UAT-1A-49 | MIG-04                                                 | **Migration.** A migration is rehearsed, undone and repeated without counting money twice                | After the restore everything is as before. No payment is there twice                                                                                                            | The restored records were identical, and nothing was counted twice                                                                                                                    | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-50 | UX-03                                                  | **Usability.** The Board approves how the screens look                                                   | The person whom the Board names approves them in writing                                                                                                                        | Pictures of 22 pages at three and more sizes are in docs/evidence/p35. Only the Board can say that they match its brand                                                               | Needs a person | None        | Board                                                      | President           | Not run          |
| UAT-1A-51 | UX-01, UX-02                                           | **Usability.** Members and officers try it on their own phones, one of them with a screen reader         | Each task is finished without help                                                                                                                                              | Automatic checks passed. No person who uses a screen reader, and no real phone, was part of them                                                                                      | Needs a person | None        | IT reviewer and the pilot group                            | IT reviewer         | Not run          |
| UAT-1A-52 | UX-04                                                  | **Website.** The links from the website lead to the right place, and carry no member data                | A confirmed link opens its address. One that is not confirmed says so and leads nowhere                                                                                         | Confirmed links opened their address, and the others could not be followed                                                                                                            | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-53 | UX-05                                                  | **Usability.** Each role lands in its own area with its next actions                                     | Each opens its own area, and the menu offers only what it may open                                                                                                              | Every role reached its own area only                                                                                                                                                  | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-54 | OPS-02                                                 | **Operations.** The assessment of the website and hosting is accepted                                    | It covers hosting, names, email and access, and the decision is recorded                                                                                                        | The assessment is written from what the public can see. Whoever manages the website must complete it, and the Board must decide (D17)                                                 | Needs a person | None        | Board, on the advice of the IT reviewer                    | IT reviewer         | Not run          |
| UAT-1A-55 | OPS-04                                                 | **Operations.** A fault reaches a named person                                                           | A named person hears of it in time                                                                                                                                              | There is no server, no monitoring service and no named person (D17, D20)                                                                                                              | Blocked        | None        | Board, on the advice of the IT reviewer                    | IT reviewer         | Not run          |
| UAT-1A-56 | OPS-05, OPS-06, FIN-06                                 | **Recovery.** The payment provider and the database stop answering, and come back                        | Nothing counts as paid without an answer. Afterwards every payment is there once, without work by hand                                                                          | Every payment, receipt and renewal was there exactly once                                                                                                                             | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-57 | OPS-03, OPS-06, MIG-04                                 | **Recovery.** A backup is restored, and the previous build works again                                   | Records, rules and files are identical, and members can sign in with both builds                                                                                                | They were identical, and both builds worked. This was one computer, not a server                                                                                                      | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-58 | OPS-06, OPS-11                                         | **Operations.** Named people answer an incident, and know when to go back                                | Each knows what to do, and members know whom to ask                                                                                                                             | Every contact in the runbook says "Not confirmed" (D20)                                                                                                                               | Blocked        | None        | Board                                                      | IT reviewer         | Not run          |
| UAT-1A-59 | OPS-07                                                 | **Operations.** The planned busiest day works on one computer                                            | No page fails, and every renewal is recorded                                                                                                                                    | No page failed and every renewal was recorded. The times are in docs/evidence/p36/recovery.md and say nothing about a server                                                          | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-60 | OPS-07                                                 | **Operations.** The real server stands the busiest day that ICF Nigeria expects                          | The agreed times are kept                                                                                                                                                       | The numbers and times are not agreed, and there is no server (D17, D20)                                                                                                               | Blocked        | None        | Board and the IT reviewer                                  | IT reviewer         | Not run          |
| UAT-1A-61 | OPS-08, OPS-09                                         | **Acceptance.** A case passes only when it was proven, and the answer stays no-go until everybody signed | The case does not pass, and the answer is no-go                                                                                                                                 | No such case passed, and every such answer was no-go                                                                                                                                  | Passed         | None        |                                                            | Board delegate      | Not run          |
| UAT-1A-62 | OPS-08, OPS-09                                         | **Acceptance.** The owners perform the cases and sign                                                    | Every owner, an independent IT reviewer and the Board, or its delegate, have signed                                                                                             | Nobody but the developer has performed a case. The owners are not confirmed (D16), and there is no staging server (D17)                                                               | Needs a person | None        | All named owners, the IT reviewer and the Board            | Board delegate      | Not run          |
| UAT-1A-63 | OPS-10                                                 | **Measures.** Measures come from records, or say that there are none                                     | No figure without a record behind it                                                                                                                                            | Every figure came from records, and the others said that there are none                                                                                                               | Passed         | None        |                                                            | Board delegate      | Not run          |
| UAT-1A-64 | OPS-10                                                 | **Measures.** Each measure has a starting point, an owner and a day to look again                        | All three are recorded for each measure                                                                                                                                         | ICF Nigeria has agreed none of them (D16, D29)                                                                                                                                        | Blocked        | None        | Board and the directors                                    | Board delegate      | Not run          |
| UAT-1A-65 | OPS-11                                                 | **Handover.** People do their tasks with the guides, and another engineer rebuilds staging               | Both succeed without help                                                                                                                                                       | The guides are drafted, but nobody has been trained, and there is no staging server (D17)                                                                                             | Blocked        | None        | Developer for the guides, the Board for the server         | IT reviewer         | Not run          |
| UAT-1A-66 | SEC-01, SEC-06                                         | **Security.** Wrong passwords and codes open nothing                                                     | Each is refused. The account waits 15 minutes, and the answer never tells whether an account exists                                                                             | Every try was refused, and the account waited                                                                                                                                         | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-67 | SEC-02, SEC-05                                         | **Security.** Every download is refused to the wrong role                                                | Only the roles of the matrix get an answer                                                                                                                                      | Everybody else was sent away each time                                                                                                                                                | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-68 | OPS-05                                                 | **Jobs.** Work that was interrupted is finished once                                                     | Each is finished after the restart, and nothing is there twice                                                                                                                  | Each was finished once                                                                                                                                                                | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-69 | MEM-12                                                 | **Reminders.** A reminder goes once, and only to people who still owe                                    | One reminder for each person. None after the payment                                                                                                                            | Each person had one, and none came after the payment                                                                                                                                  | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-70 | OPS-03, SEC-04                                         | **Recovery.** An encrypted backup is made, and restored only when it is whole and into an empty place    | The restored copy is identical. The other four are refused and write nothing                                                                                                    | It was identical, also without a storage service, and all four were refused. This was one computer, not a server                                                                      | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-71 | OPS-04, OPS-05                                         | **Operations.** Each kind of fault leads to an alert that says what to do first                          | One alert for each, without personal details, not repeated at every look, and one when it is over                                                                               | Each alert was written to a file on this computer. No person received one, which is UAT-1A-55                                                                                         | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-72 | SEC-04, OPS-01                                         | **Security.** The secret of the portal is changed, and nobody is locked out                              | It is refused while the portal runs. Afterwards old sessions are over, and the same password and codes work                                                                     | The officer signed in with the same app for codes. Everyone had to sign in again                                                                                                      | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-73 | OPS-01, SEC-04                                         | **Security.** Environments stay apart, and nothing for practice works in production                      | Each is refused before anything changes                                                                                                                                         | Each was refused. No real server exists yet, which is UAT-1A-43                                                                                                                       | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-74 | OPS-06, MIG-04                                         | **Operations.** A release needs a named approval, a fresh backup and a reviewed database change          | Every one is stopped, and no program can release by itself                                                                                                                      | Every one was stopped                                                                                                                                                                 | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-75 | MIG-04, MIG-06, OPS-03                                 | **Migration.** The day of the move: backup, final files, totals and one register                         | Every total agrees, rows that do not fit wait by name, and nothing counts twice                                                                                                 | Every total agreed. The files were invented, so no real balance was checked                                                                                                           | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-76 | MIG-04, OPS-06                                         | **Migration.** The move is stopped and undone, and works the second time                                 | The file is not added, the restored portal works, and the second attempt gives the same result. After an invitation the whole restore is refused                                | All of this was seen on one computer                                                                                                                                                  | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-77 | MIG-04, MEM-11                                         | **Migration.** Nobody is invited before the totals are signed                                            | The first is refused. Then only the first group gets an email, and each opens only their own record                                                                             | As expected. The emails stayed on this computer                                                                                                                                       | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-78 | MIG-04, MIG-06                                         | **Migration.** When Release 1A is in use, none of it is moved again                                      | Each repeat is refused by name, and the new part changes no money                                                                                                               | As expected                                                                                                                                                                           | Passed         | None        |                                                            | Finance Director    | Not run          |
| UAT-1A-79 | MIG-04, OPS-06                                         | **Migration.** Address, import, invitations and live payment each need their own permission              | Each is a No-go until its own items are met and its own paper is signed. No program does any of them                                                                            | All four are a No-go today                                                                                                                                                            | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-80 | MIG-04, MIG-06                                         | **Migration.** The real move, with signed totals and the old lists locked                                | Both directors sign the totals, the old lists refuse a change, and the first group signs in                                                                                     | Nothing is approved, and there is no server, no real file and no service account (D01, D04, D06, D16 to D21)                                                                          | Blocked        | None        | Board, both directors and the IT reviewer                  | Finance Director    | Not run          |
| UAT-1A-81 | OPS-11                                                 | **Handover.** The guides and the technical papers agree with the portal                                  | Each guide names real buttons and exactly the pages of its reader. No link is dead                                                                                              | They agreed. Whether people manage with them alone is case UAT-1A-65                                                                                                                  | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-82 | OPS-08, OPS-09                                         | **Release.** The final comparison with the proposal claims nothing that the records do not show          | Each false claim is refused, and ideas for Release 2 count for nothing                                                                                                          | Each one was refused. The answer of both releases is No-go. The signatures are case UAT-1A-62                                                                                         | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-83 | MEM-01, MEM-03, SEC-01, UX-01, UX-04                   | **Joining.** The way in: apply from the first page, and follow the application                           | The application, the billing and the membership are shown apart. "Under review" appears only once somebody has begun, without a name                                            | As expected. The page leads to Support, whose address is not confirmed                                                                                                                | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-84 | MIG-04, MEM-05, MEM-08, SEC-01, SEC-02                 | **Joining.** An existing member asks for an account                                                      | The page says the same to everybody. No record is joined by itself. The account changes neither the membership nor what is owed                                                 | As expected. The Chapter ID, the period and the invoices stayed as they were                                                                                                          | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-85 | OPS-01, OPS-05, SEC-01, SEC-04                         | **Operations.** A practice copy on a server is closed to the public and writes to its testers only       | Nobody gets in without the password. Every page says that it is a practice copy. Only testers get an email, each message once. Production refuses the settings                  | As expected, on one computer with a pretend email service. No server, address or email account exists                                                                                 | Passed         | None        |                                                            | IT reviewer         | Not run          |
| UAT-1A-86 | UX-01, SEC-01                                          | **Experience.** The sign-in page, on a computer, a tablet and a phone                                    | The photograph fills its half under a shade of 70 percent. The words stay clear. On a phone the parts stand below each other, and the ways to join and to activate stay visible | As expected. Nobody of ICF Nigeria has judged the look yet                                                                                                                            | Passed         | None        |                                                            | Board delegate      | Not run          |
| UAT-1A-87 | OPS-11, UX-01                                          | **Experience.** Help without signing in, and a question to support                                       | Support gets one email with the question and its reference. Nobody else gets anything. A question that was not taken is never called sent. The portal then erases the words     | As expected, with an invented mailbox. The real address and hours are not confirmed (D20)                                                                                             | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1A-88 | SEC-08                                                 | **Privacy.** The terms and the privacy policy are drafts until ICF Nigeria approves them                 | Both say that they are drafts and mark what is open. Production shows no draft words                                                                                            | As expected. No legal adviser and no privacy lead has read them                                                                                                                       | Passed         | None        |                                                            | Privacy lead        | Not run          |
| UAT-1B-01 | EDU-01, EDU-02                                         | **Events.** An event is prepared, approved and shown to the right people                                 | Nobody sees it before the approval. Then only its audience does, with the right hour                                                                                            | It was hidden until the approval, and the hours were right around a change of the clocks                                                                                              | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-02 | EDU-03                                                 | **Events.** Members and guests take a place once                                                         | One place for each person, with one confirmation. A guest confirms by email and gets no member record                                                                           | One place each. The guest had to confirm, and no member record was made                                                                                                               | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-03 | EDU-04                                                 | **Zoom.** Zoom fails, refuses or is off, and nobody loses a place                                        | The failure is shown and can be tried again without a second registration. With Zoom off everything else works                                                                  | Failures were shown and tried again, with one registration each. With Zoom off nothing was asked of it                                                                                | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-04 | EDU-04, EDU-05                                         | **Zoom.** The real Zoom account of ICF Nigeria is used                                                   | The same results as with the practice Zoom                                                                                                                                      | What the account supports, and a real report, are not known (D13). The adapter to Zoom is not built                                                                                   | Blocked        | None        | Education Director and the owner of the Zoom account       | Education Director  | Not run          |
| UAT-1B-05 | EDU-05                                                 | **Attendance.** An attendance report is added from a file, once                                          | Added once. The corrected one replaces it, and both stay                                                                                                                        | Added once. The first version stayed readable                                                                                                                                         | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-06 | EDU-06                                                 | **Attendance.** Repeated joins are combined fairly, and unknown people wait                              | No minute counts twice. The unknown person waits for somebody to look                                                                                                           | No minute counted twice, and the unknown person waited                                                                                                                                | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-07 | EDU-07                                                 | **Eligibility.** Only people who attended, or have an approved exception, qualify                        | Registered and absent never qualifies. Nothing is issued before the approval                                                                                                    | Absent people never qualified, and nothing was issued before the approval                                                                                                             | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-08 | EDU-08, EDU-09, EDU-10                                 | **Certificates.** One event goes from registration to certificates and a correction                      | One certificate for each person who qualified. The corrected one names the old one, which shows as replaced. The reports agree                                                  | One each. The old one showed as replaced, and the reports agreed at every step                                                                                                        | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-09 | EDU-08                                                 | **Certificates.** A certificate opens only for its owner                                                 | Refused to everyone else                                                                                                                                                        | Everyone else was refused                                                                                                                                                             | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-10 | EDU-11                                                 | **Certificates.** Credit is never promised by the portal itself                                          | Credit is printed only as the Education Director entered it and the approver saw it                                                                                             | It was printed only then                                                                                                                                                              | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-11 | EDU-10, GOV-02                                         | **Reports.** The reports of Education and the figures of the Board agree                                 | All agree. Registered people are never counted as present. Only the director gets the file                                                                                      | All agreed, and the team was refused                                                                                                                                                  | Passed         | None        |                                                            | Education Director  | Not run          |
| UAT-1B-12 | GOV-03                                                 | **Minutes.** Minutes go from the Secretary to the Board, and to nobody else                              | The Board reads the approved version only. The member is refused. Earlier versions stay                                                                                         | The Board read the approved version only, and the member was refused                                                                                                                  | Passed         | Minor       |                                                            | Secretary           | Not run          |
| UAT-1B-13 | GOV-04                                                 | **Decisions.** The decision register shows a decision without the private evidence                       | Day, owner, status and version are shown. Names, reasons and evidence are not                                                                                                   | No name, reason or evidence was shown                                                                                                                                                 | Passed         | None        |                                                            | Secretary           | Not run          |
| UAT-1B-14 | GOV-06, GOV-05                                         | **Handover.** An officer hands over, and the old session stops at once                                   | The next click is refused. Open cases move. What the old officer did keeps their name                                                                                           | The next click was refused, the cases moved, and the history kept its names                                                                                                           | Passed         | None        |                                                            | Secretary           | Not run          |
| UAT-1B-15 | GOV-02, MEM-19                                         | **Notices.** A notice reaches each member once, after somebody else approved it                          | Each person gets it once. Nobody can approve their own                                                                                                                          | Each got it once, also after the stop                                                                                                                                                 | Passed         | None        |                                                            | Secretary           | Not run          |
| UAT-1B-16 | MEM-19                                                 | **Resources.** Current members open a resource, and nobody else                                          | Only the current member can open it                                                                                                                                             | Only the current member could                                                                                                                                                         | Passed         | None        |                                                            | Membership Director | Not run          |
| UAT-1B-17 | EDU-01, EDU-02, EDU-03, EDU-07, EDU-08, EDU-09, EDU-11 | **Events.** The rules for events, attendance and certificates are the approved ones                      | They are the same                                                                                                                                                               | The written rules for events (D12), the minimum attendance and the words, signatories and credit of certificates (D11, D22) are missing. The tests use invented ones                  | Blocked        | None        | Education Director and the Board                           | Education Director  | Not run          |
| UAT-1B-18 | GOV-03, GOV-04, GOV-06, MEM-19                         | **Governance.** Who reads minutes, who agrees to a handover and which resources are open is approved     | They are the same                                                                                                                                                               | The written decisions are missing (D10, D14, D15, D23). The portal uses the drafts that the product lead gave                                                                         | Blocked        | None        | Board, President and Secretary                             | Secretary           | Not run          |
| UAT-1B-19 | EDU-10, GOV-03, GOV-06                                 | **Acceptance.** The owners of Release 1B perform the cases and sign                                      | Education, the Secretary and the President have signed                                                                                                                          | Nobody but the developer has performed a case. The owners are not confirmed (D16), and there is no staging server (D17)                                                               | Needs a person | None        | Education Director, Secretary and President                | Education Director  | Not run          |

The proposed owners are not confirmed yet (D16).

## Steps and evidence

### UAT-1A-01 A new application alerts Membership

1. Confirm an email address, fill in the application on a phone, leave, return and send it
2. Press Send five times at once

Invented records: FX-01, FX-02, FX-03, FX-04, FX-09

| Test                                                                            | File                                     | Result |
| ------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| a person applies on a phone: starts, leaves, resumes, sends once and follows it | `tests/e2e/application.spec.ts`          | Passed |
| happens once when asked five times at once, with one confirmation and one alert | `tests/integration/applications.test.ts` | Passed |

### UAT-1A-02 Membership asks for more information, then decides

1. Ask the applicant a question, answer it as the applicant, and approve as the Director
2. Try to approve as Membership support

Invented records: FX-01, FX-02, FX-03, FX-04, FX-05, FX-09

| Test                                                                        | File                               | Result |
| --------------------------------------------------------------------------- | ---------------------------------- | ------ |
| Membership asks, the applicant replies, and only the Director approves      | `tests/e2e/review.spec.ts`         | Passed |
| asks, hears back and approves, with person, time and reason at each step    | `tests/integration/review.test.ts` | Passed |
| allows support to prepare but never to decide, and refuses every other role | `tests/integration/review.test.ts` | Passed |

### UAT-1A-03 An approved member without a Global ID is activated and keeps the Chapter ID

1. Approve a person without an ICF Global ID and issue the dues
2. Pay part, then the rest
3. Renew the person in the next year

Invented records: FX-03, FX-04, FX-06

| Test                                                                                      | File                                  | Result |
| ----------------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| follows reviewed evidence for new and renewing members                                    | `tests/integration/invoicing.test.ts` | Passed |
| waits for the whole of the dues, then happens once, with its proof                        | `tests/integration/invoicing.test.ts` | Passed |
| keeps the Chapter ID of a member without a Global ID who links one later and changes tier | `tests/integration/renewals.test.ts`  | Passed |

### UAT-1A-04 A verified Global ID changes the tier, not the Chapter ID

1. Link a Global ID to a member who had none, with evidence and a second person
2. Renew for the next year
3. Correct a Global ID as the member, with a document

Invented records: FX-01, FX-02, FX-03, FX-06, FX-09

| Test                                                                                      | File                                 | Result |
| ----------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| keeps the Chapter ID of a member without a Global ID who links one later and changes tier | `tests/integration/renewals.test.ts` | Passed |
| changes a Global ID and keeps the Chapter ID, the history and the invoices                | `tests/integration/identity.test.ts` | Passed |
| a member corrects their Global ID, the Director approves, and the Chapter ID stays        | `tests/e2e/identity.spec.ts`         | Passed |

### UAT-1A-05 A possible duplicate is held for a person to decide

1. Send an application with the details of an existing member
2. Ask to join two records whose details do not agree

Invented records: FX-01, FX-02, FX-03, FX-04, FX-09

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| needs the duplicates checked, and refuses a second record for one person  | `tests/integration/review.test.ts`   | Passed |
| holds and audits every suspicious one, and changes nothing                | `tests/integration/identity.test.ts` | Passed |
| a doubtful duplicate is held, and only the reason to refuse it is offered | `tests/e2e/identity.spec.ts`         | Passed |

### UAT-1A-06 A member renews, from the start of the year to the receipt

1. Approve the dates of a renewal year
2. Confirm the dues as a member, five times at once, and pay
3. Download the list of unpaid members

Invented records: FX-02, FX-03, FX-05, FX-06

Pictures: [renewal-2-renewed](evidence/p36/renewal-2-renewed.webp)

| Test                                                                          | File                                 | Result |
| ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| a renewal year runs from its dates to a renewed member, and the unpaid list   | `tests/e2e/renewals.spec.ts`         | Passed |
| runs from the changed tier through a part payment to one new period           | `tests/integration/renewals.test.ts` | Passed |
| gives one invoice however often dues are confirmed, and none without a person | `tests/integration/renewals.test.ts` | Passed |

### UAT-1A-07 A wrong fee or a wrong amount is refused

1. Try to bill with an outdated, future, stopped or unapproved fee
2. Let the provider report another amount, then another currency

Invented records: FX-03, FX-04, FX-06

Pictures: [wrong-amount-held](evidence/p36/wrong-amount-held.webp)

| Test                                                   | File                                  | Result          |
| ------------------------------------------------------ | ------------------------------------- | --------------- |
| refuse an outdated, future, stopped or unapproved fee  | `tests/integration/invoicing.test.ts` | Passed          |
| is held, never guessed, when the evidence is not plain | `tests/integration/invoicing.test.ts` | Passed          |
| holds a payment with *                                 | `tests/integration/payments.test.ts`  | Passed (2 of 2) |
| is a hold when the provider answers *                  | `tests/integration/posting.test.ts`   | Passed (3 of 3) |

### UAT-1A-08 A failed or pending payment settles nothing

1. Return from the payment page before the provider has confirmed
2. Let a payment fail, then try again
3. Let one run out of time and be paid late

Invented records: FX-02, FX-03, FX-05, FX-06

| Test                                                                               | File                                 | Result |
| ---------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| a member pays online, and only the provider can confirm it                         | `tests/e2e/payments.spec.ts`         | Passed |
| lets a person try again after a failure, and records a failure that turns out paid | `tests/integration/payments.test.ts` | Passed |
| expires only after a last check, and still notices a late payment                  | `tests/integration/payments.test.ts` | Passed |

### UAT-1A-09 A part payment needs an agreed plan and leaves the exact balance

1. Try to pay a part without a plan
2. Agree a plan with a second person and pay its parts in order

Invented records: FX-02, FX-03, FX-04, FX-05, FX-06

Pictures: [part-payment-balance](evidence/p36/part-payment-balance.webp)

| Test                                                                          | File                                    | Result |
| ----------------------------------------------------------------------------- | --------------------------------------- | ------ |
| is refused without an approved arrangement, by the portal and by the database | `tests/integration/corrections.test.ts` | Passed |
| takes the approved parts in order and shows the exact balance after each      | `tests/integration/corrections.test.ts` | Passed |
| parts, a refund and money that does not agree go through two people           | `tests/e2e/corrections.spec.ts`         | Passed |

### UAT-1A-10 The same signed notice counts once, and a forged one never

1. Send the same signed payment notice ten times at once, then again later
2. Send a forged, a changed and an old one

Invented records: FX-02, FX-03, FX-05, FX-06

| Test                                                                             | File                                | Result |
| -------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| posts a correct payment once for ten copies at the same time, and for later ones | `tests/integration/posting.test.ts` | Passed |
| refuses what is forged, changed, old or too long, and keeps nothing of it        | `tests/integration/posting.test.ts` | Passed |
| Finance can only ask the provider again, and a forged notice is refused          | `tests/e2e/payments.spec.ts`        | Passed |

### UAT-1A-11 One company transfer pays for several members after two approvals

1. Add a bank statement with one transfer from a company
2. Propose the members it pays for, with evidence
3. Approve as the Finance Director, then as the President

Invented records: FX-02, FX-03, FX-04, FX-05, FX-06, FX-09

Pictures: [transfer-receipt-of-member-1](evidence/p36/transfer-receipt-of-member-1.webp), [transfer-receipt-of-member-2](evidence/p36/transfer-receipt-of-member-2.webp)

| Test                                                                         | File                                  | Result          |
| ---------------------------------------------------------------------------- | ------------------------------------- | --------------- |
| one company transfer for two members goes from the statement to two receipts | `tests/e2e/transfers.spec.ts`         | Passed          |
| record one company payment for several members, once, with *                 | `tests/integration/transfers.test.ts` | Passed (2 of 2) |
| needs two people, whatever roles one person holds                            | `tests/integration/transfers.test.ts` | Passed          |

### UAT-1A-12 A transfer that nobody recognises counts for nobody

1. Add a statement with an unknown transfer
2. Leave it, and look at the balances

Invented records: FX-03, FX-04, FX-06

| Test                                                                  | File                                       | Result |
| --------------------------------------------------------------------- | ------------------------------------------ | ------ |
| leaves an unknown transfer unallocated for as long as nobody knows    | `tests/integration/transfers.test.ts`      | Passed |
| never offers a match by itself, even when the name and the amount fit | `tests/integration/transfers.test.ts`      | Passed |
| agrees with a sample month worked out by hand                         | `tests/integration/reconciliation.test.ts` | Passed |

### UAT-1A-13 A sample month agrees with the figures worked out by hand

1. Enter one invented month: two online payments, a company transfer, a part payment, a refund, provider fees and an unknown transfer
2. Compare the screen, both downloads, the receipts, the accounts and the bank with the sheet

Invented records: FX-02, FX-03, FX-04, FX-05, FX-06

Pictures: [receipt](evidence/p36/receipt.webp), [difference-explained](evidence/p36/difference-explained.webp)

| Test                                                                                | File                                       | Result |
| ----------------------------------------------------------------------------------- | ------------------------------------------ | ------ |
| agrees with a sample month worked out by hand                                       | `tests/integration/reconciliation.test.ts` | Passed |
| gives the same sums on the screen, in the file, on the receipts and in the accounts | `tests/integration/reconciliation.test.ts` | Passed |
| a payment goes from the receipt to the payout, the bank line and the report         | `tests/e2e/reconciliation.spec.ts`         | Passed |

### UAT-1A-14 Each role reaches only its own pages, records and downloads

1. Open every protected page as a visitor and as each role
2. Ask for the record of another person as each role
3. Try a download without permission, a reason or a recent sign-in check

Invented records: FX-01, FX-02, FX-03

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| visitors are refused every protected page                                 | `tests/e2e/portal.spec.ts`           | Passed |
| applicant opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| member opens only its own pages, and its menu matches                     | `tests/e2e/portal.spec.ts`           | Passed |
| membership_director opens only its own pages, and its menu matches        | `tests/e2e/portal.spec.ts`           | Passed |
| membership_support opens only its own pages, and its menu matches         | `tests/e2e/portal.spec.ts`           | Passed |
| finance_director opens only its own pages, and its menu matches           | `tests/e2e/portal.spec.ts`           | Passed |
| finance_support opens only its own pages, and its menu matches            | `tests/e2e/portal.spec.ts`           | Passed |
| education_director opens only its own pages, and its menu matches         | `tests/e2e/portal.spec.ts`           | Passed |
| education_team opens only its own pages, and its menu matches             | `tests/e2e/portal.spec.ts`           | Passed |
| president opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| vice_president opens only its own pages, and its menu matches             | `tests/e2e/portal.spec.ts`           | Passed |
| board_member opens only its own pages, and its menu matches               | `tests/e2e/portal.spec.ts`           | Passed |
| secretary opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| it_admin opens only its own pages, and its menu matches                   | `tests/e2e/portal.spec.ts`           | Passed |
| are refused for every role and kind, and the owner is allowed by role     | `tests/integration/security.test.ts` | Passed |
| need the permission, a recent confirmation and a reason, and are recorded | `tests/integration/security.test.ts` | Passed |

### UAT-1A-15 Private files open only to the right people

1. Open a private file as its owner, another member, a visitor and each staff role
2. Add a file with the test virus

Invented records: FX-01, FX-02, FX-03, FX-09

| Test                                                                       | File                              | Result            |
| -------------------------------------------------------------------------- | --------------------------------- | ----------------- |
| a file is checked, downloaded by its owner only, and announced in Messages | `tests/e2e/files.spec.ts`         | Passed            |
| a file with the test virus is refused, erased and explained                | `tests/e2e/files.spec.ts`         | Passed            |
| *: only its owner and the staff who need it                                | `tests/integration/files.test.ts` | Passed (13 of 13) |

### UAT-1A-16 Staff need a second step to sign in

1. Sign in as staff without two-step verification
2. Set it up, then use a code, a used code and a backup code

Invented records: FX-01, FX-02, FX-03

| Test                                                                          | File                                 | Result |
| ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| staff without two-step verification are held back                             | `tests/e2e/access.spec.ts`           | Passed |
| staff set up two-step verification, then sign in with a code or a backup code | `tests/e2e/account.spec.ts`          | Passed |
| asks for a code at sign-in, and refuses a wrong or repeated one               | `tests/integration/security.test.ts` | Passed |

### UAT-1A-17 Access that is taken away stops at once, also in an open browser

1. Give an officer access with two approvals and leave their browser open
2. Remove the access, then click in the open browser

Invented records: FX-02, FX-03

| Test                                                                      | File                               | Result |
| ------------------------------------------------------------------------- | ---------------------------------- | ------ |
| two officers give access, one removes it, and the open browser is refused | `tests/e2e/account.spec.ts`        | Passed |
| works at once, ends every session, and is reviewed by the other officer   | `tests/integration/access.test.ts` | Passed |

### UAT-1A-18 An email that fails is tried again and arrives once

1. Let the email service fail, then recover
2. Let two workers send the same message
3. Let a message fail for good

Invented records: FX-03

| Test                                                                               | File                                 | Result |
| ---------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| tries again after a failure, with the same key and no copy of the provider’s words | `tests/integration/messages.test.ts` | Passed |
| sends once when two workers and repeats try                                        | `tests/integration/messages.test.ts` | Passed |
| wait for the super admin, who queues one again with a reason                       | `tests/integration/messages.test.ts` | Passed |

### UAT-1A-19 The January register is added once, after both directors approve

1. Add and check the three sheets as Finance support, and ask for approval
2. Approve as the Membership Director, then as the Finance Director
3. Look as a member in the register
4. Try to add the same register again

Invented records: FX-02, FX-03, FX-04

| Test                                                                                  | File                                 | Result |
| ------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| the January register is added once, after two directors who added no sheet approve it | `tests/e2e/history.spec.ts`          | Passed |
| goes in whole after two directors, and every figure can be worked out by hand         | `tests/integration/register.test.ts` | Passed |
| is refused a second time, by year and by every reference                              | `tests/integration/register.test.ts` | Passed |
| is undone as a whole when the last step fails                                         | `tests/integration/register.test.ts` | Passed |

### UAT-1A-20 Nobody in the January register is billed twice

1. Open the renewal year of a register that was added
2. Look for invoices, reminders and unpaid lines for the people in it
3. Add the bank statement that holds the January payments

Invented records: FX-03, FX-04

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| sends no invoice, reminder or unpaid line to somebody in the register     | `tests/integration/register.test.ts` | Passed |
| refuses a register with somebody who already has an invoice for that year | `tests/integration/register.test.ts` | Passed |
| does not count a bank line that the register counted                      | `tests/integration/register.test.ts` | Passed |
| never adds counted money without its renewal, nor bills anyone twice      | `tests/integration/register.test.ts` | Passed |

### UAT-1A-25 A flood of forged payment notices cannot stop the real ones

1. Send 200 signed notices from one address, then 20 forged ones from another
2. Send a real notice from the address that must wait

Invented records: FX-03, FX-06

| Test                                                                       | File                                | Result |
| -------------------------------------------------------------------------- | ----------------------------------- | ------ |
| makes an address wait after many forged notices, and never a busy provider | `tests/integration/posting.test.ts` | Passed |
| refuses what is forged, changed, old or too long, and keeps nothing of it  | `tests/integration/posting.test.ts` | Passed |

### UAT-1A-26 Hostile requests change nothing and reveal nothing

1. Send the forms and downloads of the portal from another website
2. Put hostile text in the address of every page, and in a name
3. Read everything that is sent to the browser

Invented records: FX-02

| Test                                                                     | File                       | Result          |
| ------------------------------------------------------------------------ | -------------------------- | --------------- |
| no address that changes something accepts a request from another website | `tests/e2e/safety.spec.ts` | Passed          |
| a form of the portal, sent from another website, changes nothing         | `tests/e2e/safety.spec.ts` | Passed          |
| the code sent to browsers holds no secret and no server code             | `tests/e2e/safety.spec.ts` | Passed          |
| strange addresses never break a page of *                                | `tests/e2e/safety.spec.ts` | Passed (6 of 6) |
| words that look like code stay words                                     | `tests/e2e/safety.spec.ts` | Passed          |
| damaged requests get a short answer without details of the server        | `tests/e2e/safety.spec.ts` | Passed          |
| private pages are not kept by browsers, and hold no password or session  | `tests/e2e/safety.spec.ts` | Passed          |

### UAT-1A-27 The portal works on a phone, by keyboard and on a slow connection

1. Open every page of five roles at 320, 390, 640, 768 and 1440 pixels
2. Go through each page with the Tab key only
3. Sign in and open the member pages on a simulated slow connection

Invented records: FX-01, FX-02

| Test                                                                          | File                              | Result          |
| ----------------------------------------------------------------------------- | --------------------------------- | --------------- |
| every page of * fits five sizes, and has a title of its own                   | `tests/e2e/usability.spec.ts`     | Passed (6 of 6) |
| the pages of * work by keyboard, with a visible focus                         | `tests/e2e/usability.spec.ts`     | Passed (6 of 6) |
| a member can use the portal on a slow connection                              | `tests/e2e/usability.spec.ts`     | Passed          |
| places for messages exist before there is a message                           | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| a refused form goes to the field, says why, and keeps the button within reach | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| a button that is busy keeps the keyboard and sends once                       | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| a lost connection never claims that nothing was saved, and loses no words     | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| after a decision the page says what happened, and the keyboard goes there     | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| a slow page says that it is loading, and later offers to try again            | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| text at double size, and long names with accents, still fit on *              | `tests/e2e/accessibility.spec.ts` | Passed (4 of 4) |
| one long line never makes the boxes around it wider than the screen           | `tests/e2e/accessibility.spec.ts` | Passed (2 of 2) |
| nothing is clipped at *                                                       | `tests/e2e/design.spec.ts`        | Passed (4 of 4) |
| protected pages fit every screen size                                         | `tests/e2e/portal.spec.ts`        | Passed          |

### UAT-1A-28 A new person without a Global ID goes from the application to an active membership

1. Apply on a phone without an ICF credential or a Global ID
2. Approve as the Membership Director and issue the dues as the Finance Director
3. Try the member pages before paying, then pay online

Invented records: FX-01, FX-02, FX-05, FX-09

Pictures: [joining-1-application-sent](evidence/p36/joining-1-application-sent.webp), [joining-2-approved](evidence/p36/joining-2-approved.webp), [joining-3-paid](evidence/p36/joining-3-paid.webp), [joining-4-member](evidence/p36/joining-4-member.webp)

| Test                                                                                      | File                       | Result |
| ----------------------------------------------------------------------------------------- | -------------------------- | ------ |
| a new person without a Global ID applies, is approved, pays the dues and becomes a member | `tests/e2e/review.spec.ts` | Passed |

### UAT-1A-29 An existing member with a verified Global ID claims the record, renews and pays

1. Invite a member who is already in the list, and let them choose a password
2. Claim the record, confirm the dues and pay online
3. Look at the receipt and at the Chapter ID

Invented records: FX-01, FX-02, FX-03, FX-05, FX-09

Pictures: [renewal-1-claimed](evidence/p36/renewal-1-claimed.webp), [renewal-2-renewed](evidence/p36/renewal-2-renewed.webp), [renewal-3-receipt](evidence/p36/renewal-3-receipt.webp)

| Test                                                                          | File                                 | Result |
| ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| an existing member claims their record, renews, pays and keeps the Chapter ID | `tests/e2e/renewals.spec.ts`         | Passed |
| lets an existing member claim their own record, once                          | `tests/integration/identity.test.ts` | Passed |
| never uses an existing account without a review by two people                 | `tests/integration/identity.test.ts` | Passed |

### UAT-1A-31 A report of ICF Global is held for review and changes nothing by itself

1. Add the same report twice
2. Add a later report with another date, then an older one

Invented records: FX-03

| Test                                                                               | File                                | Result |
| ---------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| changes nothing when the same people are imported again, and refuses the same file | `tests/integration/imports.test.ts` | Passed |
| shows a changed date for review, ignores an older report and repeats nothing       | `tests/integration/imports.test.ts` | Passed |
| records valid, expired and unclear, and never touches membership or billing        | `tests/integration/imports.test.ts` | Passed |

### UAT-1A-32 ICF Global status, Chapter status and dues are three separate things

1. Take a lapsed member whose ICF Global membership is valid, and send the dues
2. Look at the record, then pay

Invented records: FX-03, FX-06

| Test                                                                                 | File                                   | Result |
| ------------------------------------------------------------------------------------ | -------------------------------------- | ------ |
| are kept apart: valid with ICF Global, lapsed with the Chapter, and dues outstanding | `tests/integration/renewals.test.ts`   | Passed |
| finds the ICF Global mismatches, and only those                                      | `tests/integration/dashboards.test.ts` | Passed |

### UAT-1A-33 A member keeps their own profile up to date

1. Change the ordinary details and the photo
2. Add protected details to the form by hand
3. Ask for another name

Invented records: FX-02, FX-03, FX-09

| Test                                                                                | File                                  | Result |
| ----------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| a member completes their profile, adds a photo and is found by another member       | `tests/e2e/directory.spec.ts`         | Passed |
| a name correction waits for review                                                  | `tests/e2e/directory.spec.ts`         | Passed |
| saves ordinary fields at once and records which, never what they say                | `tests/integration/directory.test.ts` | Passed |
| ignores protected details that someone adds to the form                             | `tests/integration/directory.test.ts` | Passed |
| waits for the Director, then changes the record and the account, not the Chapter ID | `tests/integration/directory.test.ts` | Passed |

### UAT-1A-34 Members find each other, and hidden details never leave the server

1. Search as a current member, a lapsed member and a visitor
2. Read the answer of the server for a hidden phone number

Invented records: FX-02, FX-03, FX-09

| Test                                                                         | File                                  | Result |
| ---------------------------------------------------------------------------- | ------------------------------------- | ------ |
| hidden details and people never leave the server, however they are asked for | `tests/e2e/directory.spec.ts`         | Passed |
| visitors, staff and members out of date cannot search or see a photo         | `tests/e2e/directory.spec.ts`         | Passed |
| returns only the approved fields, and never a hidden one                     | `tests/integration/directory.test.ts` | Passed |
| drops a member on the next request once they are suspended                   | `tests/integration/directory.test.ts` | Passed |

### UAT-1A-35 Every figure for Membership and Finance equals the records behind it

1. Open each figure and count its records
2. Compare an invented ledger with sums worked out by hand

Invented records: FX-02, FX-03, FX-05, FX-06

| Test                                                                                | File                                   | Result |
| ----------------------------------------------------------------------------------- | -------------------------------------- | ------ |
| equals the records on every page of the list that it opens                          | `tests/integration/dashboards.test.ts` | Passed |
| gives these exact sums, and the list, the file and the Board page agree             | `tests/integration/dashboards.test.ts` | Passed |
| counts a failed payment until its invoice is paid                                   | `tests/integration/dashboards.test.ts` | Passed |
| on a phone, Finance goes from a figure to the invoices behind it and downloads them | `tests/e2e/dashboards.spec.ts`         | Passed |

### UAT-1A-36 The Board sees totals and nothing about a person

1. Open the Board page as a Board member
2. Try to open, change and download a record

Invented records: FX-01, FX-02, FX-03, FX-06

| Test                                          | File                                   | Result |
| --------------------------------------------- | -------------------------------------- | ------ |
| the Board page holds totals and no names      | `tests/e2e/portal.spec.ts`             | Passed |
| gives the Board the same numbers as the lists | `tests/integration/dashboards.test.ts` | Passed |
| says nothing about a person to the Board      | `tests/integration/dashboards.test.ts` | Passed |

### UAT-1A-37 An imported member is asked for what is missing, and nothing is made up

1. Import a member with empty details
2. Sign in as that member

Invented records: FX-03, FX-07, FX-08, FX-09

| Test                                                                             | File                                  | Result |
| -------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| asks an imported member for what is still missing, and fills in nothing (MEM-18) | `tests/integration/history.test.ts`   | Passed |
| lists what an imported member still has to add, without filling anything in      | `tests/integration/directory.test.ts` | Passed |
| never supplies a date or a currency that is not there                            | `tests/unit/history.test.ts`          | Passed |

### UAT-1A-38 An issued invoice never changes when the fees change

1. Issue an invoice, then change the fee and the name
2. Correct a mistake

Invented records: FX-02, FX-03, FX-04, FX-06

| Test                                                                        | File                                  | Result |
| --------------------------------------------------------------------------- | ------------------------------------- | ------ |
| keep their own copy of everything, whatever changes later                   | `tests/integration/invoicing.test.ts` | Passed |
| are voided with a reason and replaced, and nothing is lost                  | `tests/integration/invoicing.test.ts` | Passed |
| Finance prepares fees, the President approves, and a member sees an invoice | `tests/e2e/invoicing.spec.ts`         | Passed |

### UAT-1A-39 Paying for something other than dues never starts a membership

1. Issue and pay an invoice for a workshop

Invented records: FX-03, FX-04, FX-06

| Test                                                           | File                                  | Result |
| -------------------------------------------------------------- | ------------------------------------- | ------ |
| are itemised from approved fees and never touch a membership   | `tests/integration/invoicing.test.ts` | Passed |
| cannot carry dues, a made-up price, or fees from two schedules | `tests/integration/invoicing.test.ts` | Passed |

### UAT-1A-40 A refund or a chargeback is an entry of its own

1. Refund a part, with evidence and a second person
2. Record a chargeback

Invented records: FX-03, FX-04, FX-06

| Test                                                                  | File                                    | Result |
| --------------------------------------------------------------------- | --------------------------------------- | ------ |
| change nothing until the money has left, and never touch the original | `tests/integration/corrections.test.ts` | Passed |
| need another person, a recent sign-in check, and a role               | `tests/integration/corrections.test.ts` | Passed |
| count once a second person approves: the bank has the money already   | `tests/integration/corrections.test.ts` | Passed |
| keeps the membership and asks Membership to look, once                | `tests/integration/renewals.test.ts`    | Passed |

### UAT-1A-41 Important actions leave a trace that nobody can change

1. Give access, download a list, decide, correct a payment and issue a certificate
2. Try to change the trace, also as the owner of the database

Invented records: FX-01, FX-03

| Test                                                                             | File                                 | Result |
| -------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| can be added to but not changed by the app                                       | `tests/integration/database.test.ts` | Passed |
| cannot be changed by the owner role either                                       | `tests/integration/database.test.ts` | Passed |
| shows everything to the President, technical events to IT, and nothing to others | `tests/integration/access.test.ts`   | Passed |
| need the permission, a recent confirmation and a reason, and are recorded        | `tests/integration/security.test.ts` | Passed |
| never writes personal data or secrets into the audit history                     | `tests/integration/security.test.ts` | Passed |

### UAT-1A-42 The portal refuses to start on a server with unsafe settings

1. Start it as staging and as production with a missing, weak or shared setting
2. Use a database that holds test accounts

Invented records: FX-02, FX-03

| Test                                                                 | File                                  | Result            |
| -------------------------------------------------------------------- | ------------------------------------- | ----------------- |
| rejects *                                                            | `tests/unit/env.test.ts`              | Passed (26 of 26) |
| never prints a rejected value                                        | `tests/unit/env.test.ts`              | Passed            |
| must encrypt the connection to the database and check who answers    | `tests/unit/hardening.test.ts`        | Passed            |
| the server refuses to start with unsafe settings                     | `tests/e2e/access.spec.ts`            | Passed            |
| staging and production refuse a database that holds test accounts    | `tests/e2e/account.spec.ts`           | Passed            |
| travel over encrypted connections only, and scripts cannot read them | `tests/integration/hardening.test.ts` | Passed            |

### UAT-1A-44 A privacy request is logged, assigned and answered

1. Ask for a correction as a member
2. Assign and answer it as Membership

Invented records: FX-01, FX-02, FX-03, FX-09

| Test                                                                                | File                                  | Result |
| ----------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| a privacy request is assigned, answered and read by the person who sent it          | `tests/e2e/directory.spec.ts`         | Passed |
| are logged, assigned and answered, and the person sees the answer but not the notes | `tests/integration/directory.test.ts` | Passed |
| are handled by Membership only, and never by the person who asked                   | `tests/integration/directory.test.ts` | Passed |
| never happens on a schedule while no period is approved                             | `tests/integration/files.test.ts`     | Passed |

### UAT-1A-47 A dry run is repeatable, and every difference is explained

1. Check the invented files twice
2. Compare the rows and the money with the files

Invented records: FX-03, FX-07, FX-08

| Test                                                                                     | File                                | Result |
| ---------------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| gives identical results for the same rows, and a later file adds only what is new        | `tests/integration/history.test.ts` | Passed |
| accounts for every row and amount of the payments, and changes nothing before approval   | `tests/integration/history.test.ts` | Passed |
| gives the Finance Director a log that can be added up and names nobody                   | `tests/integration/history.test.ts` | Passed |
| needs the person named by Membership, then an explanation that still fits, then approval | `tests/integration/history.test.ts` | Passed |

### UAT-1A-49 A migration is rehearsed, undone and repeated without counting money twice

1. Back up, import, import again and add a later file
2. Restore the backup

Invented records: FX-07, FX-08

| Test | File                            | Result            |
| ---- | ------------------------------- | ----------------- |
| *    | `scripts/rehearse-migration.ts` | Passed (12 of 12) |

### UAT-1A-52 The links from the website lead to the right place, and carry no member data

1. Open Join, Renew, sign-in and Events with and without a confirmed address

Invented records: none of their own

| Test                                                                          | File                      | Result |
| ----------------------------------------------------------------------------- | ------------------------- | ------ |
| Join leads to the open application, and stays closed where it is switched off | `tests/e2e/entry.spec.ts` | Passed |
| unconfirmed links are labelled and cannot be followed                         | `tests/e2e/entry.spec.ts` | Passed |
| confirmed links open the configured addresses                                 | `tests/e2e/entry.spec.ts` | Passed |
| every internal link reaches a page and an existing section                    | `tests/e2e/entry.spec.ts` | Passed |

### UAT-1A-53 Each role lands in its own area with its next actions

1. Sign in as each of the 13 roles

Invented records: FX-01, FX-02

| Test                                                                | File                        | Result            |
| ------------------------------------------------------------------- | --------------------------- | ----------------- |
| sends each role to its own area after sign-in                       | `tests/unit/routes.test.ts` | Passed            |
| never offer a page the person cannot open, or one that is not ready | `tests/unit/routes.test.ts` | Passed            |
| the queue searches, filters, pages and opens a record by keyboard   | `tests/e2e/portal.spec.ts`  | Passed            |
| * opens only its own pages, and its menu matches                    | `tests/e2e/portal.spec.ts`  | Passed (13 of 13) |

### UAT-1A-56 The payment provider and the database stop answering, and come back

1. Let the provider give no answer while ten people pay, and lose half of its notices
2. Switch the database off and on
3. Stop the worker in the middle of 290 renewals

Invented records: FX-13

| Test                                                                                                                  | File                           | Result |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------ |
| every payment notice was accepted, also when it came twice                                                            | `scripts/rehearse-recovery.ts` | Passed |
| * renewals gave exactly that many payments, receipts and renewed memberships, although the worker was killed half-way | `scripts/rehearse-recovery.ts` | Passed |
| the money recorded equals the dues, to the kobo                                                                       | `scripts/rehearse-recovery.ts` | Passed |
| notices are still accepted                                                                                            | `scripts/rehearse-recovery.ts` | Passed |
| nothing is recorded as paid without the answer of the provider                                                        | `scripts/rehearse-recovery.ts` | Passed |
| afterwards each payment is recorded once, also those whose notice was lost                                            | `scripts/rehearse-recovery.ts` | Passed |
| the health address says so                                                                                            | `scripts/rehearse-recovery.ts` | Passed |
| the answers tell a visitor nothing about the server                                                                   | `scripts/rehearse-recovery.ts` | Passed |
| the server wrote that it failed, without an address, a name or the values of a query                                  | `scripts/rehearse-recovery.ts` | Passed |
| it recovers without a restart                                                                                         | `scripts/rehearse-recovery.ts` | Passed |

### UAT-1A-57 A backup is restored, and the previous build works again

1. Back up, lose the records and the files, and restore both
2. Start the build of the step before on the restored records

Invented records: FX-13

| Test                                                                  | File                           | Result |
| --------------------------------------------------------------------- | ------------------------------ | ------ |
| the restored records and rules are identical                          | `scripts/rehearse-recovery.ts` | Passed |
| all private files are back and unchanged                              | `scripts/rehearse-recovery.ts` | Passed |
| a member signs in to the restored portal and sees their receipt       | `scripts/rehearse-recovery.ts` | Passed |
| the previous build works on the same database, and shows the receipts | `scripts/rehearse-recovery.ts` | Passed |

### UAT-1A-59 The planned busiest day works on one computer

1. Send in 290 renewals while 50 people of 1,000 members are signed in

Invented records: FX-13

| Test                                               | File                           | Result |
| -------------------------------------------------- | ------------------------------ | ------ |
| no page failed for the * people who were signed in | `scripts/rehearse-recovery.ts` | Passed |

### UAT-1A-61 A case passes only when it was proven, and the answer stays no-go until everybody signed

1. Leave out a test, skip one, and let one fail
2. Claim more than the records say

Invented records: none of their own

| Test                                                                               | File                           | Result            |
| ---------------------------------------------------------------------------------- | ------------------------------ | ----------------- |
| when *                                                                             | `tests/unit/uat.test.ts`       | Passed (12 of 12) |
| counts a failure as blocking until somebody rates it, and a fixed defect as closed | `tests/unit/uat.test.ts`       | Passed            |
| cover every requirement, or say why not and who must act                           | `tests/unit/uat.test.ts`       | Passed            |
| is no-go when *                                                                    | `tests/unit/readiness.test.ts` | Passed (16 of 16) |
| claims nothing that the other records do not support                               | `tests/unit/readiness.test.ts` | Passed            |

### UAT-1A-63 Measures come from records, or say that there are none

1. Open the page with the measures

Invented records: FX-03, FX-06

| Test                                              | File                                   | Result |
| ------------------------------------------------- | -------------------------------------- | ------ |
| come from records, or say that there are none     | `tests/integration/dashboards.test.ts` | Passed |
| has a meaning, a source, an owner and its own key | `tests/integration/dashboards.test.ts` | Passed |

### UAT-1A-66 Wrong passwords and codes open nothing

1. Try three wrong passwords, a wrong code, a used code and a used backup code
2. Use an old reset link and a link of somebody whose access ended

Invented records: FX-01, FX-03

| Test                                                                            | File                                  | Result |
| ------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| refuses a wrong password, an unverified email and public registration           | `tests/integration/auth.test.ts`      | Passed |
| limits repeated sign-in attempts                                                | `tests/integration/auth.test.ts`      | Passed |
| blocks an account for 15 minutes after three wrong passwords, from any address  | `tests/integration/security.test.ts`  | Passed |
| limits code guesses for the account, even from different addresses              | `tests/integration/security.test.ts`  | Passed |
| accepts each backup code once                                                   | `tests/integration/security.test.ts`  | Passed |
| refuses an expired reset link                                                   | `tests/integration/security.test.ts`  | Passed |
| resets a password once, ends every session, and gives strangers the same answer | `tests/integration/security.test.ts`  | Passed |
| are cancelled together with somebody’s access                                   | `tests/integration/hardening.test.ts` | Passed |
| a wrong password shows an error                                                 | `tests/e2e/access.spec.ts`            | Passed |

### UAT-1A-67 Every download is refused to the wrong role

1. Ask each of the eight downloads as a visitor and as each of the 13 roles

Invented records: FX-01, FX-02

| Test                                                                      | File                       | Result |
| ------------------------------------------------------------------------- | -------------------------- | ------ |
| every download answers only the right roles, and sends everyone else away | `tests/e2e/portal.spec.ts` | Passed |

### UAT-1A-68 Work that was interrupted is finished once

1. Stop the worker between two steps of a certificate, an import and a notice
2. Queue the same job many times

Invented records: FX-01, FX-02, FX-03, FX-04, FX-06, FX-09, FX-11, FX-12

| Test                                                                          | File                                     | Result |
| ----------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| starts again cleanly after it stopped between the file and the record         | `tests/integration/certificates.test.ts` | Passed |
| leaves one PDF and one message, however often and however many run            | `tests/integration/certificates.test.ts` | Passed |
| runs a check once, however often the job repeats, and starts a lost one again | `tests/integration/imports.test.ts`      | Passed |
| makes no second copy when the worker stops just after sending                 | `tests/integration/messages.test.ts`     | Passed |
| is sent once by two workers, and a stop halfway leaves nothing behind         | `tests/integration/notices.test.ts`      | Passed |
| between the answer and the payment leave nothing half done, and are made good | `tests/integration/posting.test.ts`      | Passed |
| that lose every notice do not lose the payment                                | `tests/integration/posting.test.ts`      | Passed |
| Background jobs shows the super admin counts, never people                    | `tests/e2e/files.spec.ts`                | Passed |

### UAT-1A-69 A reminder goes once, and only to people who still owe

1. Look for reminders many times
2. Pay while one is waiting

Invented records: FX-03, FX-06

| Test                                                                            | File                                 | Result |
| ------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| go once to each person who still owes, however often the worker looks           | `tests/integration/renewals.test.ts` | Passed |
| are cancelled by a full payment while queued, and the waiting job sends nothing | `tests/integration/renewals.test.ts` | Passed |

### UAT-1A-70 An encrypted backup is made, and restored only when it is whole and into an empty place

1. Make a backup with the command of a server while the portal runs
2. Restore it into an empty database and folder, and compare every record, rule and file
3. Try it with another key, a changed part, a missing file, and over existing records
4. Make one while no storage service is connected, and restore it

Invented records: FX-03, FX-06, FX-14

| Test                                                                          | File                                   | Result |
| ----------------------------------------------------------------------------- | -------------------------------------- | ------ |
| without a storage service the records are backed up                           | `scripts/rehearse-operations.ts`       | Passed |
| and that backup restores into the same records and rules                      | `scripts/rehearse-operations.ts`       | Passed |
| files that no storage service holds are said, and the records are kept        | `scripts/rehearse-operations.ts`       | Passed |
| keeps every record without a storage service, and counts the files as missing | `tests/integration/operations.test.ts` | Passed |
| the backup is made and opened again to check it                               | `scripts/rehearse-operations.ts`       | Passed |
| the folder shows no name, address or file name                                | `scripts/rehearse-operations.ts`       | Passed |
| the command says that every record, rule and file is identical                | `scripts/rehearse-operations.ts`       | Passed |
| our own count of the restored database agrees                                 | `scripts/rehearse-operations.ts`       | Passed |
| our own check of every file agrees                                            | `scripts/rehearse-operations.ts`       | Passed |
| another key is refused                                                        | `scripts/rehearse-operations.ts`       | Passed |
| a backup with one changed bit is refused                                      | `scripts/rehearse-operations.ts`       | Passed |
| a backup without one of its files is refused                                  | `scripts/rehearse-operations.ts`       | Passed |
| a database that holds records is never overwritten                            | `scripts/rehearse-operations.ts`       | Passed |
| after these four nothing was written anywhere                                 | `scripts/rehearse-operations.ts`       | Passed |
| a member signs in to the restored portal and opens their file                 | `scripts/rehearse-operations.ts`       | Passed |
| notices a part that was changed, cut short, longer, exchanged or lost         | `tests/integration/operations.test.ts` | Passed |
| is removed only after the agreed period, and three whole ones always stay     | `tests/integration/operations.test.ts` | Passed |

### UAT-1A-71 Each kind of fault leads to an alert that says what to do first

1. Stop the portal, the worker and the database, and let a backup fail
2. Let a payment differ, and let work, emails, notices and files wait or fail
3. Correct each fault

Invented records: FX-03, FX-06, FX-14

| Test                                                                | File                                   | Result            |
| ------------------------------------------------------------------- | -------------------------------------- | ----------------- |
| all is well: nothing is sent                                        | `scripts/rehearse-operations.ts`       | Passed            |
| a payment of another amount: *                                      | `scripts/rehearse-operations.ts`       | Passed            |
| the next look does not tell it again                                | `scripts/rehearse-operations.ts`       | Passed            |
| the portal is stopped                                               | `scripts/rehearse-operations.ts`       | Passed            |
| the worker is stopped, and 20 minutes pass: *                       | `scripts/rehearse-operations.ts`       | Passed            |
| the worker is back: all three are over without help                 | `scripts/rehearse-operations.ts`       | Passed            |
| invented rows of failed work, *                                     | `scripts/rehearse-operations.ts`       | Passed            |
| the database does not answer: *                                     | `scripts/rehearse-operations.ts`       | Passed            |
| the database is back: *                                             | `scripts/rehearse-operations.ts`       | Passed            |
| 27 hours pass without a backup                                      | `scripts/rehearse-operations.ts`       | Passed            |
| no alert, and nothing that the commands wrote, *                    | `scripts/rehearse-operations.ts`       | Passed            |
| says for each what to do first, who does it and where it is written | `tests/unit/operations.test.ts`        | Passed            |
| *                                                                   | `tests/integration/operations.test.ts` | Passed (38 of 38) |

### UAT-1A-72 The secret of the portal is changed, and nobody is locked out

1. Try to change it while the portal runs
2. Stop the portal, change it, start again, and sign in as an officer

Invented records: FX-03, FX-06, FX-14

| Test                                                                  | File                                   | Result |
| --------------------------------------------------------------------- | -------------------------------------- | ------ |
| while the portal runs it is refused, and nothing changes              | `scripts/rehearse-operations.ts`       | Passed |
| a weak new secret is refused                                          | `scripts/rehearse-operations.ts`       | Passed |
| the old session is over                                               | `scripts/rehearse-operations.ts`       | Passed |
| an officer signs in with the same password and the same app for codes | `scripts/rehearse-operations.ts`       | Passed |
| keeps the codes of everyone, ends every session and is recorded       | `tests/integration/operations.test.ts` | Passed |
| is refused while the portal or the worker runs                        | `tests/integration/operations.test.ts` | Passed |

### UAT-1A-73 Environments stay apart, and nothing for practice works in production

1. Start, move and back up a database with the settings of another environment
2. Try every practice switch of development in production

Invented records: FX-03, FX-06, FX-14

| Test                                                                                                           | File                                   | Result            |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------- |
| a program of another environment refuses the restored database                                                 | `scripts/rehearse-operations.ts`       | Passed            |
| a database of staging is refused by the portal, the worker and the migration once it holds an invented account | `scripts/rehearse-operations.ts`       | Passed            |
| is written once, and nobody changes it                                                                         | `tests/integration/operations.test.ts` | Passed            |
| stops the portal and the migration of any other environment                                                    | `tests/integration/operations.test.ts` | Passed            |
| is refused for a database of another environment, and leaves nothing behind                                    | `tests/integration/operations.test.ts` | Passed            |
| refuses *                                                                                                      | `tests/unit/operations.test.ts`        | Passed (32 of 32) |
| holds no secret for *                                                                                          | `tests/unit/operations.test.ts`        | Passed (2 of 2)   |

### UAT-1A-74 A release needs a named approval, a fresh backup and a reviewed database change

1. Ask for a release without an approval, for another commit, without a backup, and while the go/no-go says no
2. Add a database change that deletes something

Invented records: none of their own

| Test                                                                          | File                            | Result            |
| ----------------------------------------------------------------------------- | ------------------------------- | ----------------- |
| has nothing against it only when everything is there                          | `tests/unit/operations.test.ts` | Passed            |
| is stopped by *                                                               | `tests/unit/operations.test.ts` | Passed (11 of 11) |
| needs no go/no-go for staging, but the same approval and backup               | `tests/unit/operations.test.ts` | Passed            |
| is never started by a program: CI holds no deployment and no secret           | `tests/unit/operations.test.ts` | Passed            |
| stops one that is new, risky, changed or gone, until a person has written why | `tests/unit/operations.test.ts` | Passed            |
| finds every migration of the project recorded                                 | `tests/unit/operations.test.ts` | Passed            |

### UAT-1A-75 The day of the move: backup, final files, totals and one register

1. Import, back up, and restore the backup somewhere else
2. Send the final files, and compare every total with the one worked out by hand
3. Add the January register with two approvals

Invented records: FX-03, FX-07, FX-08, FX-15

| Test                                                                                       | File                                | Result |
| ------------------------------------------------------------------------------------------ | ----------------------------------- | ------ |
| the encrypted backup is made, and opens                                                    | `scripts/rehearse-cutover.ts`       | Passed |
| restored somewhere else, every record, rule and file is identical                          | `scripts/rehearse-cutover.ts`       | Passed |
| the three new Chapter IDs came in, and the one that the new list lost is still here        | `scripts/rehearse-cutover.ts`       | Passed |
| a name that differs did not change the record                                              | `scripts/rehearse-cutover.ts`       | Passed |
| the January register goes in once, after both directors                                    | `scripts/rehearse-cutover.ts`       | Passed |
| earlier payments, for each year and currency                                               | `scripts/rehearse-cutover.ts`       | Passed |
| the command gives the same sums, and those of the balances and the register                | `scripts/rehearse-cutover.ts`       | Passed |
| it names one record that the newest list no longer has, and how many people can be invited | `scripts/rehearse-cutover.ts`       | Passed |
| no live payment, receipt, invoice or membership was made                                   | `scripts/rehearse-cutover.ts`       | Passed |
| every source file is kept and unchanged                                                    | `scripts/rehearse-cutover.ts`       | Passed |
| writes counts and record numbers, never a name or an address                               | `tests/integration/cutover.test.ts` | Passed |

### UAT-1A-76 The move is stopped and undone, and works the second time

1. State one naira too many for a file
2. Go back to the backup, start the portal and begin again
3. Find a fault after people were invited

Invented records: FX-07, FX-08, FX-15

| Test                                                                       | File                          | Result |
| -------------------------------------------------------------------------- | ----------------------------- | ------ |
| a source that states one naira more than its file is not added             | `scripts/rehearse-cutover.ts` | Passed |
| a file that waits is named, so that nobody forgets it                      | `scripts/rehearse-cutover.ts` | Passed |
| the check finds nothing that a restore would lose                          | `scripts/rehearse-cutover.ts` | Passed |
| the backup gives back exactly what was there when the window opened        | `scripts/rehearse-cutover.ts` | Passed |
| the portal runs on the restored records                                    | `scripts/rehearse-cutover.ts` | Passed |
| the same file gives the same result and fingerprint as before the way back | `scripts/rehearse-cutover.ts` | Passed |
| going back as a whole is refused, and it says what people would lose       | `scripts/rehearse-cutover.ts` | Passed |
| refuses the way back as soon as anybody did something                      | `tests/unit/cutover.test.ts`  | Passed |

### UAT-1A-77 Nobody is invited before the totals are signed

1. Try to invite somebody while invitations are closed
2. Open them for the first group, and let one person sign in

Invented records: FX-01, FX-02, FX-03, FX-07, FX-08, FX-09, FX-15

| Test                                                                                | File                                 | Result |
| ----------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| nobody can be invited while the totals are not signed                               | `scripts/rehearse-cutover.ts`        | Passed |
| only the first group got one, kept as a file on this computer                       | `scripts/rehearse-cutover.ts`        | Passed |
| the invited person chooses a password, signs in and sees their own record offered   | `scripts/rehearse-cutover.ts`        | Passed |
| they open that record and nobody else’s                                             | `scripts/rehearse-cutover.ts`        | Passed |
| an invitation that is not used yet can be taken back by itself                      | `scripts/rehearse-cutover.ts`        | Passed |
| two minutes after the start the monitor has nothing to report                       | `scripts/rehearse-cutover.ts`        | Passed |
| invites nobody while invitations are closed, and still ends the ones that were sent | `tests/integration/identity.test.ts` | Passed |
| nobody can be invited while invitations are closed, and the page says why           | `tests/e2e/identity.spec.ts`         | Passed |
| counts who can be invited, and who must be contacted another way                    | `tests/integration/cutover.test.ts`  | Passed |

### UAT-1A-78 When Release 1A is in use, none of it is moved again

1. Ask for the first move again, and for its payments and register
2. Add a part that was never moved

Invented records: FX-07, FX-08, FX-15

| Test                                                                             | File                          | Result |
| -------------------------------------------------------------------------------- | ----------------------------- | ------ |
| the first move is refused                                                        | `scripts/rehearse-cutover.ts` | Passed |
| so are its payments and its register, each by name                               | `scripts/rehearse-cutover.ts` | Passed |
| a part that was never moved is not refused for that reason                       | `scripts/rehearse-cutover.ts` | Passed |
| the portal itself refuses the same payments and the same register                | `scripts/rehearse-cutover.ts` | Passed |
| old forms and a new Global report come in, and no money changes                  | `scripts/rehearse-cutover.ts` | Passed |
| never repeats a part of Release 1A once it is in use, except a new Global report | `tests/unit/cutover.test.ts`  | Passed |

### UAT-1A-79 Address, import, invitations and live payment each need their own permission

1. Ask for each step while items are open
2. Sign one, and ask for the others

Invented records: FX-07, FX-08, FX-15

| Test                                                                            | File                          | Result            |
| ------------------------------------------------------------------------------- | ----------------------------- | ----------------- |
| the check says no: a rehearsal is not the move, and the checklist is open       | `scripts/rehearse-cutover.ts` | Passed            |
| has nothing against it only when everything is there                            | `tests/unit/cutover.test.ts`  | Passed            |
| is stopped by *                                                                 | `tests/unit/cutover.test.ts`  | Passed (18 of 18) |
| lets a step go on only when its items are met and its own permission is signed  | `tests/unit/cutover.test.ts`  | Passed            |
| claims nothing that the other records do not support, and permits nothing today | `tests/unit/cutover.test.ts`  | Passed            |
| names everything that has to be confirmed                                       | `tests/unit/cutover.test.ts`  | Passed            |
| is never carried out by a program                                               | `tests/unit/cutover.test.ts`  | Passed            |

### UAT-1A-81 The guides and the technical papers agree with the portal

1. Compare the words, pages and pictures of each guide with the portal
2. Follow every link, and compare the list of endpoints and settings with the program

Invented records: none of their own

| Test                                                           | File                        | Result            |
| -------------------------------------------------------------- | --------------------------- | ----------------- |
| * prints in bold only words that the portal shows              | `tests/unit/guides.test.ts` | Passed (8 of 8)   |
| * lists exactly the pages that its reader can open             | `tests/unit/guides.test.ts` | Passed (8 of 8)   |
| uses every picture once, and has a file and words for each     | `tests/unit/guides.test.ts` | Passed            |
| * has no dead link                                             | `tests/unit/guides.test.ts` | Passed (43 of 43) |
| describe every endpoint, and none that is gone                 | `tests/unit/guides.test.ts` | Passed            |
| give the state of every feature that can be switched           | `tests/unit/guides.test.ts` | Passed            |
| name an owner for every measure, and invent no starting figure | `tests/unit/guides.test.ts` | Passed            |

### UAT-1A-82 The final comparison with the proposal claims nothing that the records do not show

1. Give each section and each requirement one result, worked out from the other records
2. Try to call something delivered without acceptance, a service connected without a test, or something deferred without a decision

Invented records: none of their own

| Test                                                                         | File                                    | Result          |
| ---------------------------------------------------------------------------- | --------------------------------------- | --------------- |
| gives each requirement one result, and each section of the proposal a place  | `tests/unit/release-comparison.test.ts` | Passed          |
| calls nothing delivered without acceptance, its decisions and its services   | `tests/unit/release-comparison.test.ts` | Passed          |
| calls nothing built that the run of the developer did not show               | `tests/unit/release-comparison.test.ts` | Passed          |
| calls a service connected only with a day, a proof and its decision          | `tests/unit/release-comparison.test.ts` | Passed          |
| defers nothing without a written decision                                    | `tests/unit/release-comparison.test.ts` | Passed          |
| keeps Release 2 out of the requirements, the cases and the comparison        | `tests/unit/release-comparison.test.ts` | Passed          |
| put every item and every signature under a condition                         | `tests/unit/release-comparison.test.ts` | Passed          |
| name a person, a permission and a reason to stop for each step of the launch | `tests/unit/release-comparison.test.ts` | Passed          |
| * has no dead link and does not claim that all is finished                   | `tests/unit/release-comparison.test.ts` | Passed (7 of 7) |

### UAT-1A-83 The way in: apply from the first page, and follow the application

1. Start from the sign-in page, give a name and an email address, and choose a password with the emailed link
2. Fill in the five steps, leave, return and send
3. Read the page of the application before and after somebody in Membership takes it

Invented records: FX-01, FX-02, FX-03, FX-04, FX-05, FX-09

Pictures: [p30a-sign-in-phone](evidence/p36/p30a-sign-in-phone.webp), [p30a-sign-in-desktop](evidence/p36/p30a-sign-in-desktop.webp), [p30a-wizard-phone](evidence/p36/p30a-wizard-phone.webp), [p30a-wizard-desktop](evidence/p36/p30a-wizard-desktop.webp), [p30a-applicant-dashboard-phone](evidence/p36/p30a-applicant-dashboard-phone.webp), [p30a-applicant-dashboard-desktop](evidence/p36/p30a-applicant-dashboard-desktop.webp), [p30a-director-approval-phone](evidence/p36/p30a-director-approval-phone.webp), [p30a-director-approval-desktop](evidence/p36/p30a-director-approval-desktop.webp)

| Test                                                                                  | File                                     | Result |
| ------------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| Apply for Membership stands in the menu, on the home page and beside the sign-in form | `tests/e2e/entry.spec.ts`                | Passed |
| a person applies on a phone: starts, leaves, resumes, sends once and follows it       | `tests/e2e/application.spec.ts`          | Passed |
| Membership asks, the applicant replies, and only the Director approves                | `tests/e2e/review.spec.ts`               | Passed |
| needs a name, and lets nobody rename an account that is in use or was invited         | `tests/integration/applications.test.ts` | Passed |
| keeps a draft from before the step was split in two                                   | `tests/integration/applications.test.ts` | Passed |
| are asked in order, and a step without required answers still has to be seen          | `tests/unit/application-fields.test.ts`  | Passed |

### UAT-1A-84 An existing member asks for an account

1. Ask for an account with and without a record, confirm with the emailed link, and compare what the page says
2. As the Director, look at the records that share a detail and invite the member
3. Try the same as another role, for your own request, and while invitations are closed

Invented records: FX-02, FX-03

Pictures: [p30a-account-request](evidence/p36/p30a-account-request.webp)

| Test                                                                                         | File                                         | Result |
| -------------------------------------------------------------------------------------------- | -------------------------------------------- | ------ |
| an existing member asks for an account, Membership invites them, and they claim their record | `tests/e2e/activation.spec.ts`               | Passed |
| requests for an account are closed with the invitations, and hidden from other roles         | `tests/e2e/activation.spec.ts`               | Passed |
| says the same whatever is true, and tells only the owner of the address                      | `tests/integration/account-requests.test.ts` | Passed |
| is open to nobody outside Membership, and closing it only to the Director                    | `tests/integration/account-requests.test.ts` | Passed |
| shows the records that share a detail, and joins nothing by itself                           | `tests/integration/account-requests.test.ts` | Passed |
| ends in an invitation that changes neither the membership nor what is owed                   | `tests/integration/account-requests.test.ts` | Passed |
| never lets an unconfirmed request, or an account in use, skip the second person              | `tests/integration/account-requests.test.ts` | Passed |

### UAT-1A-85 A practice copy on a server is closed to the public and writes to its testers only

1. Open pages and addresses of the copy without its password, and with a wrong one
2. Set up the first two officers, follow the emailed link and sign in
3. Ask for an account with an address that is not on the list of testers
4. Use the same settings for production

Invented records: FX-03

| Test                                                                                   | File                                 | Result            |
| -------------------------------------------------------------------------------------- | ------------------------------------ | ----------------- |
| without the password of the site staging does not start                                | `scripts/rehearse-staging.ts`        | Passed            |
| without the password nobody sees a page or an address                                  | `scripts/rehearse-staging.ts`        | Passed            |
| the health address answers a watcher outside, and says nothing else                    | `scripts/rehearse-staging.ts`        | Passed            |
| with it each page says that it is a practice copy with draft rules                     | `scripts/rehearse-staging.ts`        | Passed            |
| the first two officers get their email, each once                                      | `scripts/rehearse-staging.ts`        | Passed            |
| it comes from the practice copy, with an address of this staging                       | `scripts/rehearse-staging.ts`        | Passed            |
| somebody who is not a tester gets the same answer and no email                         | `scripts/rehearse-staging.ts`        | Passed            |
| a message whose answer was lost is tried again, and does not go twice                  | `scripts/rehearse-staging.ts`        | Passed            |
| the President follows the link, chooses a password, adds a code and opens Staff access | `scripts/rehearse-staging.ts`        | Passed            |
| events and applications are open for a test                                            | `scripts/rehearse-staging.ts`        | Passed            |
| the same settings in production are refused, each by name                              | `scripts/rehearse-staging.ts`        | Passed            |
| no address, name, password or key is in what the programs wrote                        | `scripts/rehearse-staging.ts`        | Passed            |
| *                                                                                      | `tests/unit/staging.test.ts`         | Passed (11 of 11) |
| let visitors reach the portal only through the server in front                         | `tests/unit/operations.test.ts`      | Passed            |
| keep addresses, sign-ins and links out of the log                                      | `tests/unit/operations.test.ts`      | Passed            |
| give the key and the login of the owner to the backup only                             | `tests/unit/operations.test.ts`      | Passed            |
| start only what a build makes, never as the administrator, and again after a fault     | `tests/unit/operations.test.ts`      | Passed            |
| back up every night and look every five minutes                                        | `tests/unit/operations.test.ts`      | Passed            |
| leaves out everybody who is not a tester, on staging                                   | `tests/integration/messages.test.ts` | Passed            |

### UAT-1A-86 The sign-in page, on a computer, a tablet and a phone

1. Open the sign-in page at nine sizes, from 1920 to 320 pixels wide
2. Use the keyboard only, and look at the password before sending it
3. Sign in, and choose a new password

Invented records: FX-02

Pictures: [p30b-sign-in-phone](evidence/p36/p30b-sign-in-phone.webp), [p30b-sign-in-tablet](evidence/p36/p30b-sign-in-tablet.webp), [p30b-sign-in-desktop](evidence/p36/p30b-sign-in-desktop.webp)

| Test                                                                             | File                        | Result            |
| -------------------------------------------------------------------------------- | --------------------------- | ----------------- |
| the photograph fills its half of the sign-in page under a shade of 70 percent    | `tests/e2e/support.spec.ts` | Passed            |
| the password can be looked at, and the keyboard is easy to see on the photograph | `tests/e2e/support.spec.ts` | Passed            |
| a forgotten password is replaced by email link, once                             | `tests/e2e/account.spec.ts` | Passed            |
| *                                                                                | `tests/unit/design.test.ts` | Passed (35 of 35) |

### UAT-1A-87 Help without signing in, and a question to support

1. Open Support from the footer of several pages, and read an answer
2. Send a question with a wrong address, then with a right one
3. Send too many, one from another site, and one while no address is set

Invented records: FX-02

Pictures: [p30b-support-phone](evidence/p36/p30b-support-phone.webp), [p30b-support-desktop](evidence/p36/p30b-support-desktop.webp), [p30b-support-sent](evidence/p36/p30b-support-sent.webp)

| Test                                                                                | File                                | Result          |
| ----------------------------------------------------------------------------------- | ----------------------------------- | --------------- |
| the footer leads to three pages that need no sign-in, from every part of the portal | `tests/e2e/support.spec.ts`         | Passed          |
| Support answers questions by keyboard, and sends a question once                    | `tests/e2e/support.spec.ts`         | Passed          |
| without a mailbox Support has answers and no form                                   | `tests/e2e/support.spec.ts`         | Passed          |
| *                                                                                   | `tests/integration/support.test.ts` | Passed (8 of 8) |
| name buttons and pages by the words that the portal really shows                    | `tests/unit/public-pages.test.ts`   | Passed          |

### UAT-1A-88 The terms and the privacy policy are drafts until ICF Nigeria approves them

1. Open both pages without signing in, and use their list of sections
2. Look for a promise that nobody decided
3. Open both with the settings of production

Invented records: FX-02

Pictures: [p30b-terms-and-conditions-phone](evidence/p36/p30b-terms-and-conditions-phone.webp), [p30b-terms-and-conditions-desktop](evidence/p36/p30b-terms-and-conditions-desktop.webp), [p30b-privacy-phone](evidence/p36/p30b-privacy-phone.webp), [p30b-privacy-desktop](evidence/p36/p30b-privacy-desktop.webp)

| Test                                                                                    | File                              | Result          |
| --------------------------------------------------------------------------------------- | --------------------------------- | --------------- |
| the terms and the privacy policy say that they are drafts, and are easy to move through | `tests/e2e/support.spec.ts`       | Passed          |
| are not approved by anybody yet                                                         | `tests/unit/public-pages.test.ts` | Passed          |
| * never shows draft words in production                                                 | `tests/unit/public-pages.test.ts` | Passed (2 of 2) |
| promise nothing that nobody decided                                                     | `tests/unit/public-pages.test.ts` | Passed          |

### UAT-1B-01 An event is prepared, approved and shown to the right people

1. Prepare an event as the Education team, and send it for approval
2. Look for it as a visitor and as a member, before and after the approval
3. Read its time in another time zone

Invented records: FX-02, FX-03, FX-09

| Test                                                                           | File                               | Result |
| ------------------------------------------------------------------------------ | ---------------------------------- | ------ |
| an event goes from draft to approval, places, a new time and cancellation      | `tests/e2e/events.spec.ts`         | Passed |
| an event for members stays hidden from visitors, and its drafter cannot decide | `tests/e2e/events.spec.ts`         | Passed |
| by the Membership Director publishes the event as it was sent                  | `tests/integration/events.test.ts` | Passed |
| follows its approved audience                                                  | `tests/integration/events.test.ts` | Passed |
| shows the right hour elsewhere before and after the clocks change              | `tests/unit/events.test.ts`        | Passed |

### UAT-1B-02 Members and guests take a place once

1. Take the same place twice, and the last place at the same moment as somebody else
2. Ask for a place as a guest

Invented records: FX-03, FX-09

| Test                                                                    | File                               | Result |
| ----------------------------------------------------------------------- | ---------------------------------- | ------ |
| is given once, with a confirmation, and can be given up and taken again | `tests/integration/events.test.ts` | Passed |
| goes to one person when two ask for the last one                        | `tests/integration/events.test.ts` | Passed |
| counts only after the emailed link, and makes no member record          | `tests/integration/events.test.ts` | Passed |

### UAT-1B-03 Zoom fails, refuses or is off, and nobody loses a place

1. Let Zoom fail, refuse and answer too late
2. Switch Zoom off, as for an account that does not support it

Invented records: FX-02, FX-03, FX-10

Pictures: [zoom-failure](evidence/p36/zoom-failure.webp)

| Test                                                               | File                             | Result |
| ------------------------------------------------------------------ | -------------------------------- | ------ |
| Zoom follows an event, and a failure is seen and tried again       | `tests/e2e/attendance.spec.ts`   | Passed |
| reaches Zoom once, also when the job runs twice at the same moment | `tests/integration/zoom.test.ts` | Passed |
| is not sent twice when the answer was lost                         | `tests/integration/zoom.test.ts` | Passed |
| never depends on Zoom, and fails in sight after three tries        | `tests/integration/zoom.test.ts` | Passed |
| fails at once when Zoom refuses, and after three requests in a day | `tests/integration/zoom.test.ts` | Passed |
| is not asked for while Zoom is off, for a draft or without a kind  | `tests/integration/zoom.test.ts` | Passed |
| waits quietly while Zoom is off, and is queued again once it is on | `tests/integration/zoom.test.ts` | Passed |

### UAT-1B-05 An attendance report is added from a file, once

1. Add a report with Zoom switched off
2. Add the same file again, then a corrected one

Invented records: FX-02, FX-03, FX-10, FX-12

Pictures: [attendance-replaced](evidence/p36/attendance-replaced.webp)

| Test                                                                   | File                                   | Result |
| ---------------------------------------------------------------------- | -------------------------------------- | ------ |
| a report is tried, corrected, added and later replaced                 | `tests/e2e/attendance.spec.ts`         | Passed |
| cannot be added twice, not even at the same moment or to another event | `tests/integration/attendance.test.ts` | Passed |
| makes a corrected file the next version, and keeps the earlier one     | `tests/integration/attendance.test.ts` | Passed |

### UAT-1B-06 Repeated joins are combined fairly, and unknown people wait

1. Read a report with overlapping joins and an unknown address

Invented records: FX-03, FX-10, FX-12

| Test                                                                  | File                                    | Result |
| --------------------------------------------------------------------- | --------------------------------------- | ------ |
| counts an overlap once                                                | `tests/unit/eligibility.test.ts`        | Passed |
| does not count the time between two joins                             | `tests/unit/eligibility.test.ts`        | Passed |
| leaves an exact repeat to a person                                    | `tests/unit/eligibility.test.ts`        | Passed |
| only suggests by name or another address, and never a cancelled place | `tests/unit/eligibility.test.ts`        | Passed |
| can be corrected, and every answer stays                              | `tests/integration/eligibility.test.ts` | Passed |

### UAT-1B-07 Only people who attended, or have an approved exception, qualify

1. Judge a list with present, late and absent people, and one exception
2. Send it, and approve it as somebody else

Invented records: FX-01, FX-02, FX-03, FX-10, FX-11, FX-12

Pictures: [list-to-approve](evidence/p36/list-to-approve.webp)

| Test                                                                                 | File                                     | Result |
| ------------------------------------------------------------------------------------ | ---------------------------------------- | ------ |
| attendance becomes an approved list, and registration alone does not qualify         | `tests/e2e/eligibility.spec.ts`          | Passed |
| goes from a mixed report to an approved list, and registration alone never qualifies | `tests/integration/eligibility.test.ts`  | Passed |
| is not decided by anyone who had a hand in it or is on it                            | `tests/integration/eligibility.test.ts`  | Passed |
| never lets a registration alone qualify, also not by exception                       | `tests/unit/eligibility.test.ts`         | Passed |
| puts the boundary exactly on the minimum                                             | `tests/unit/eligibility.test.ts`         | Passed |
| makes nothing while a list waits, is returned, or was withdrawn from the approver    | `tests/integration/certificates.test.ts` | Passed |

### UAT-1B-08 One event goes from registration to certificates and a correction

1. Follow one webinar with repeated, late, absent and unknown people
2. Repeat the job that makes the certificates
3. Correct a name

Invented records: FX-01, FX-02, FX-03, FX-11, FX-12

Pictures: [certificate-replaced](evidence/p36/certificate-replaced.webp), [certificates-of-an-event](evidence/p36/certificates-of-an-event.webp)

| Test                                                                               | File                                     | Result |
| ---------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| gives reports that match the raw records at every step                             | `tests/integration/webinar.test.ts`      | Passed |
| an approved list becomes certificates that only their owners open                  | `tests/e2e/certificates.spec.ts`         | Passed |
| gives each listed person one certificate that matches them, the event and a number | `tests/integration/certificates.test.ts` | Passed |
| leaves one PDF and one message, however often and however many run                 | `tests/integration/certificates.test.ts` | Passed |
| replaces a certificate with a new one, linked both ways                            | `tests/integration/certificates.test.ts` | Passed |
| withdraws a certificate and puts nothing in its place                              | `tests/integration/certificates.test.ts` | Passed |

### UAT-1B-09 A certificate opens only for its owner

1. Open it as another member, a visitor and each staff role
2. Use the private link of a guest for another certificate

Invented records: FX-01, FX-02, FX-03, FX-11, FX-12

| Test                                                                    | File                                     | Result |
| ----------------------------------------------------------------------- | ---------------------------------------- | ------ |
| lets a current member open their own valid file, and nobody else        | `tests/integration/certificates.test.ts` | Passed |
| gives a guest their own certificate by their private link, and no other | `tests/integration/certificates.test.ts` | Passed |
| refuses every command and list to every other role                      | `tests/integration/certificates.test.ts` | Passed |
| visitors and other roles are refused                                    | `tests/e2e/certificates.spec.ts`         | Passed |

### UAT-1B-10 Credit is never promised by the portal itself

1. Make a certificate without credit, and one with credit that was entered with proof
2. Try to put credit into the words of an event or a design

Invented records: FX-01, FX-03, FX-09, FX-11, FX-12

| Test                                                                                    | File                                     | Result |
| --------------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| is printed only as the Education Director entered it and the approver saw it            | `tests/integration/certificates.test.ts` | Passed |
| is refused from anyone else, in part, without proof, or while it is closed              | `tests/integration/certificates.test.ts` | Passed |
| may not promise credit, print an unknown letter or name half a signatory                | `tests/integration/certificates.test.ts` | Passed |
| can stay unfinished, but is sent only when it is whole, ahead and free of credit claims | `tests/integration/events.test.ts`       | Passed |

### UAT-1B-11 The reports of Education and the figures of the Board agree

1. Compare each total with its people
2. Compare the Board page for the same days
3. Take the file as the team, then as the director

Invented records: FX-01, FX-02, FX-03, FX-04, FX-11, FX-12

Pictures: [education-report](evidence/p36/education-report.webp)

| Test                                                                                         | File                                   | Result |
| -------------------------------------------------------------------------------------------- | -------------------------------------- | ------ |
| Education goes from a total to the people behind it, and only the director takes a file      | `tests/e2e/education-reports.spec.ts`  | Passed |
| refuses every other role, and every export without the right person, reason and confirmation | `tests/integration/webinar.test.ts`    | Passed |
| never takes a place for attendance                                                           | `tests/unit/education-reports.test.ts` | Passed |
| equal a count by hand, and are closed with their part                                        | `tests/integration/notices.test.ts`    | Passed |

### UAT-1B-12 Minutes go from the Secretary to the Board, and to nobody else

1. Write, send and approve minutes, then open them to the Board
2. Use the direct address of the file as a member
3. Let the Membership Director stand in for the President

Invented records: FX-01, FX-02, FX-03, FX-09

Pictures: [minutes-for-the-board](evidence/p36/minutes-for-the-board.webp)

| Test                                                                            | File                                | Result |
| ------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| minutes go from the Secretary to the President to the Board, and to nobody else | `tests/e2e/minutes.spec.ts`         | Passed |
| the Membership Director approves minutes while the President is away            | `tests/e2e/minutes.spec.ts`         | Passed |
| go from a draft to approved minutes, and keep every version and answer          | `tests/integration/minutes.test.ts` | Passed |
| is refused to everyone who is not named, for every call                         | `tests/integration/minutes.test.ts` | Passed |
| never holds a trace of anything else, also in a search                          | `tests/integration/minutes.test.ts` | Passed |

### UAT-1B-13 The decision register shows a decision without the private evidence

1. Record a decision from approved minutes, and change it
2. Join it to an approval in the portal

Invented records: FX-01, FX-03, FX-09

| Test                                                                                        | File                                | Result |
| ------------------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| come from approved minutes only, and keep their versions                                    | `tests/integration/minutes.test.ts` | Passed |
| are joined to an approval, and its staff read no more than the number, day, status and note | `tests/integration/minutes.test.ts` | Passed |
| lists approvals of the portal without a name, a reason or evidence                          | `tests/integration/minutes.test.ts` | Passed |
| is for the Secretary, needs a reason and a confirmation, and is recorded                    | `tests/integration/minutes.test.ts` | Passed |

### UAT-1B-14 An officer hands over, and the old session stops at once

1. Hand over the office of Secretary with a browser still open
2. Look for the open cases and the history

Invented records: FX-01, FX-02, FX-03, FX-04, FX-09

Pictures: [handover-done](evidence/p36/handover-done.webp)

| Test                                                                                           | File                                  | Result |
| ---------------------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| a Secretary hands over, and the old page, session and link stop working at once                | `tests/e2e/handovers.spec.ts`         | Passed |
| waits for approval, then ends the old role, starts the new one and moves the cases in one step | `tests/integration/handovers.test.ts` | Passed |
| is any two of the three offices, and nobody else                                               | `tests/integration/handovers.test.ts` | Passed |
| never includes the person who leaves or the person who comes in                                | `tests/integration/handovers.test.ts` | Passed |
| a changed, deleted or half-done handover                                                       | `tests/integration/handovers.test.ts` | Passed |

### UAT-1B-15 A notice reaches each member once, after somebody else approved it

1. Write a notice, approve it as another officer, and let two workers send it
2. Stop the worker halfway

Invented records: FX-01, FX-02, FX-04

Pictures: [notice-read](evidence/p36/notice-read.webp)

| Test                                                                                 | File                                | Result |
| ------------------------------------------------------------------------------------ | ----------------------------------- | ------ |
| a notice is written, approved by somebody else and read by a member after signing in | `tests/e2e/notices.spec.ts`         | Passed |
| goes from words to approval to each person once, and says only that it waits         | `tests/integration/notices.test.ts` | Passed |
| is never approved by somebody who worked on it                                       | `tests/integration/notices.test.ts` | Passed |
| is not sent twice in the same words, also when two people try together               | `tests/integration/notices.test.ts` | Passed |
| is sent once by two workers, and a stop halfway leaves nothing behind                | `tests/integration/notices.test.ts` | Passed |

### UAT-1B-16 Current members open a resource, and nobody else

1. Publish a resource after approval
2. Open it as a current member, a lapsed member and a visitor

Invented records: FX-01, FX-02, FX-04

| Test                                                                       | File                                | Result |
| -------------------------------------------------------------------------- | ----------------------------------- | ------ |
| a resource reaches current members after approval and is gone once removed | `tests/e2e/notices.spec.ts`         | Passed |
| are seen by current members only after somebody else approved them         | `tests/integration/notices.test.ts` | Passed |
| close the document together with the entry                                 | `tests/integration/notices.test.ts` | Passed |

## Wrong role, wrong owner

Every protected area as four kinds of person. Each cell names a test and its result in this run.

| Area                                               | Visitor                                                                                                                                      | Wrong role                                                                                                                                                                              | Wrong owner                                                                                                                                                              | Right person                                                                                                                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Applications                                       | Passed: visitors are refused every protected page; a copied request does nothing for a visitor, a member or staff                            | Passed: refuses every other role each command, whatever two-step says                                                                                                                   | Passed: shows each applicant only their own application                                                                                                                  | Passed: a person applies on a phone: starts, leaves, resumes, sends once and follows it                                                                            |
| Review of applications                             | Passed: visitors are refused every protected page                                                                                            | Passed: allows support to prepare but never to decide, and refuses every other role                                                                                                     | Passed: keeps people away from their own application, whatever roles they hold                                                                                           | Passed: Membership asks, the applicant replies, and only the Director approves                                                                                     |
| Member records and protected edits                 | Passed: visitors are refused every protected page; every download answers only the right roles, and sends everyone else away                 | Passed: refuses every other role, for every command and query                                                                                                                           | Passed: keeps approval away from the person who asked, the member, and an old confirmation                                                                               | Passed: a member corrects their Global ID, the Director approves, and the Chapter ID stays                                                                         |
| Profile, directory and photos                      | Passed: visitors, staff and members out of date cannot search or see a photo                                                                 | Passed: refuses every other role, and members who are not current                                                                                                                       | Passed: must be the member’s own headshot, used once and not refused                                                                                                     | Passed: a member completes their profile, adds a photo and is found by another member                                                                              |
| Imports, earlier payments and the January register | Passed: visitors are refused every protected page; the log address refuses visitors, other sites and wrong roles                             | Passed: is closed to every other role and to a session without two-step verification; lets every other role neither look, ask nor approve                                               | Passed: lets nobody else in: every role, and the person who added the file                                                                                               | Passed: the January register is added once, after two directors who added no sheet approve it                                                                      |
| Fees and invoices                                  | Passed: visitors are refused every protected page; every download answers only the right roles, and sends everyone else away                 | Passed: is checked again by every command and list, for every role; a request to issue, sent by anyone else, is refused                                                                 | Passed: shows people their own invoices only, and nothing to those whose membership ended                                                                                | Passed: Finance prepares fees, the President approves, and a member sees an invoice                                                                                |
| Online payments and receipts                       | Passed: visitors are refused every protected page                                                                                            | Passed: is its owner, and Finance without being able to change it; is only for the Finance Director, with a reason, and never for a held amount                                         | Passed: is only for the person the invoice is for, and only for what is still owed; open for the beneficiary and the Finance Director only, and each opening is recorded | Passed: a member pays online, and only the provider can confirm it                                                                                                 |
| Renewals                                           | Passed: the unpaid list is refused to everyone else and to other sites                                                                       | Passed: allows each step only to its own roles                                                                                                                                          | Passed: shows and confirms only the signed-in member, whatever is sent                                                                                                   | Passed: an existing member claims their record, renews, pays and keeps the Chapter ID                                                                              |
| Corrections and refunds                            | Passed: visitors are refused every protected page                                                                                            | Passed: is only Finance and the approver, for every function; the approver page and accounts are refused to others                                                                      | Passed: shows a person only their own history, and nothing once suspended                                                                                                | Passed: parts, a refund and money that does not agree go through two people                                                                                        |
| Bank transfers and reconciliation                  | Passed: visitors are refused every protected page; every download answers only the right roles, and sends everyone else away                 | Passed: * answers only the right roles; refuses every command and list to every other role                                                                                              | Passed: refuses the person who proposed, and anybody whose own invoice it is; is closed to the person whose payment it is about, in the portal and in the database       | Passed: one company transfer for two members goes from the statement to two receipts                                                                               |
| Private files                                      | Passed: the upload address refuses visitors, other sites, wrong roles and enormous files                                                     | Passed: is closed to every role that may not add that kind                                                                                                                              | Passed: *: only its owner and the staff who need it                                                                                                                      | Passed: a file is checked, downloaded by its owner only, and announced in Messages                                                                                 |
| Events, attendance and Zoom                        | Passed: requests from other sites, made-up links and closed events are refused; attendance and Zoom are closed to everyone outside Education | Passed: is closed to everyone but the Membership Director and those who step in; is only for Education                                                                                  | Passed: is refused to anyone who had a hand in the event, also through another role; is not possible on a draft, for another person, or once the event has started       | Passed: an event goes from draft to approval, places, a new time and cancellation                                                                                  |
| Certificates                                       | Passed: visitors and other roles are refused                                                                                                 | Passed: refuses every command and list to every other role                                                                                                                              | Passed: lets a current member open their own valid file, and nobody else                                                                                                 | Passed: an approved list becomes certificates that only their owners open                                                                                          |
| Minutes and decisions                              | Passed: visitors are refused every protected page; every download answers only the right roles, and sends everyone else away                 | Passed: is refused to everyone who is not named, for every call                                                                                                                         | Passed: are approved by the President, with a recent confirmation, and never by their writer                                                                             | Passed: minutes go from the Secretary to the President to the Board, and to nobody else                                                                            |
| Notices and resources                              | Passed: visitors are refused every protected page                                                                                            | Passed: may be written and answered only by the offices for it; open only to the offices for them                                                                                       | Passed: is read by the person who got it and nobody else; is never approved by somebody who worked on it                                                                 | Passed: a notice is written, approved by somebody else and read by a member after signing in                                                                       |
| Staff access, handovers and support                | Passed: visitors are refused every protected page                                                                                            | Passed: is refused to every role except the two officers; is any two of the three offices, and nobody else; is refused to everybody else, for an own record, and without an exact match | Passed: never includes the person who leaves or the person who comes in; refuses your own access, repeated requests and unsafe input                                     | Passed: two officers give access, one removes it, and the open browser is refused; a Secretary hands over, and the old page, session and link stop working at once |
| Figures, trace and background jobs                 | Passed: visitors are refused every protected page                                                                                            | Passed: is read only by the roles that may, whatever a page shows; shows everything to the President, technical events to IT, and nothing to others                                     | These hold no record of one person’s own                                                                                                                                 | Passed: on a phone, Finance goes from a figure to the invoices behind it and downloads them; Background jobs shows the super admin counts, never people            |

## Invented records

No record here belongs to a real person. Tests make their own copies with a random part in the name, so that they never share one.

| ID    | What it is                                                                                                           | Made by                           |
| ----- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| FX-01 | One account for each role (`<role>@example.test`), Ada, Bayo, Chika and others called Example, and `SAMPLE-` records | `scripts/sample-data.ts`          |
| FX-02 | A fresh account for each browser test (`e2e-<random>@example.test`), with a record `T-<letters>` for a member        | `tests/e2e/accounts.ts`           |
| FX-03 | Accounts for each role in database tests, called after their role                                                    | `tests/integration/people.ts`     |
| FX-04 | Applicants with whole answers, and a document that passed its checks                                                 | `tests/integration/applicants.ts` |
| FX-05 | Approved fees: 2,500.50 for a workshop and 1,234.50 for dues of tier T1. ICF Nigeria has decided no fee              | `tests/e2e/invoices.ts`           |
| FX-06 | Confirmed payments of the practice provider                                                                          | `tests/integration/payments.ts`   |
| FX-07 | A member list, old forms, earlier and later payments, and opening balances                                           | `tests/fixtures/migration`        |
| FX-08 | A January register in three sheets: renewals, payments and money without an owner                                    | `tests/fixtures/migration`        |
| FX-09 | Small PDF files and pictures, a program with a false name, and the harmless test virus                               | `tests/sample-files.ts`           |
| FX-10 | An approved evening on 14 March 2026 with Host Example                                                               | `tests/approved-event.ts`         |
| FX-11 | The same evening with places and attendance that are present, late, absent and unknown                               | `tests/attended-event.ts`         |
| FX-12 | An approved attendance rule and an approved certificate design. ICF Nigeria has decided neither                      | `tests/approved-rule.ts`          |
| FX-13 | One thousand members called Person, 300 renewals of 100.50 and 200 private files                                     | `scripts/rehearse-recovery.ts`    |
| FX-14 | Sixty members, 120 private files, faults and an address for alerts, made for the practice of backups                 | `scripts/rehearse-operations.ts`  |
| FX-15 | A final Master List and a Global report, with a new, a changed, a missing and two people of one email                | `tests/fixtures/cutover`          |

## Defects

| ID        | Case      | Severity | Owner        | Found                                                                             | Problem                                                                                                                                                                                                                                                                                                                                                     | State                                                                                                                                                               |
| --------- | --------- | -------- | ------------ | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DEF-24-01 | UAT-1A-19 | Blocking | Developer    | While the January step was built, before the first full run                       | A register without any unmatched money could never be approved: an empty Unmatched sheet did not count as agreeing with a stated total of nothing                                                                                                                                                                                                           | Fixed. A stated total of 0 rows and 0.00 now agrees with an empty sheet. Covered by tests/integration/register.test.ts                                              |
| DEF-24-02 | UAT-1A-20 | Minor    | Developer    | First full run                                                                    | Two test files used the same membership years, so their invented fees overlapped and two tests stopped early. The portal was right to refuse the overlap                                                                                                                                                                                                    | Fixed. Each file has years of its own now                                                                                                                           |
| DEF-24-03 | UAT-1A-14 | Minor    | Developer    | First full run                                                                    | The page test took the new January register page for a home page of its own, and expected another start page for two roles. The portal opened the right one                                                                                                                                                                                                 | Fixed. The test now reads which pages are home pages from the list of pages                                                                                         |
| DEF-24-04 | UAT-1A-14 | Minor    | Developer    | Second full run                                                                   | The test that asks for every record as every role ran past its limit of 5 seconds, because the other tests leave many records. Nothing was opened to the wrong person                                                                                                                                                                                       | Fixed. The test may take 30 seconds. What it checks is the same                                                                                                     |
| DEF-25-01 | UAT-1A-26 | Blocking | Developer    | In the recovery rehearsal of P25, while the database was switched off             | When a database query failed, the server wrote the query with its values to its log. A value can be an email address or a name. Only invented people were involved                                                                                                                                                                                          | Fixed. Errors are written by their kind, code and place only. Covered by tests/unit/safe-console.test.ts and by the rehearsal                                       |
| DEF-25-02 | UAT-1A-25 | Major    | Developer    | Known since P18, corrected in P25                                                 | Anyone could send refused payment notices without limit, which could fill the log                                                                                                                                                                                                                                                                           | Fixed. An address must wait after 20 refused notices in a minute. Covered by tests/integration/posting.test.ts                                                      |
| DEF-25-03 | UAT-1A-26 | Minor    | Developer    | First run of the new security tests                                               | An address with a zero character caused a server error, and strange text in the address of a file could enter the audit history                                                                                                                                                                                                                             | Fixed. Such an address is refused, and the history keeps only what is shaped like an ID                                                                             |
| DEF-25-04 | UAT-1A-27 | Minor    | Developer    | First run of the slow connection test                                             | After a correct password the Sign in button looked ready again for some seconds while the next page was loading, so people could press it twice                                                                                                                                                                                                             | Fixed. The button says "Please wait" until the next page is there                                                                                                   |
| DEF-25-05 | UAT-1A-27 | Minor    | Developer    | Accessibility scan of every page in P25                                           | A page that was not found inside the signed-in area had two main regions, one inside the other, which confuses screen readers                                                                                                                                                                                                                               | Fixed. It has a message of its own inside the frame. Covered by tests/e2e/usability.spec.ts                                                                         |
| DEF-35-15 | UAT-1A-27 | Minor    | Developer    | Review of every page in P35, where it is P35-15                                   | On phones a few buttons in lists sit on the left instead of under their text                                                                                                                                                                                                                                                                                | **Open**                                                                                                                                                            |
| DEF-36-01 | UAT-1A-61 | Minor    | Developer    | When the browser tests first ran on a new database of their own                   | The browser tests could start only on a database that another run had prepared, because the portal looks at its database before it starts. The portal was right to refuse an empty one                                                                                                                                                                      | Fixed. The run prepares its new databases before anything starts                                                                                                    |
| DEF-36-02 | UAT-1A-61 | Major    | Developer    | First try of the run of P36, which was stopped and not recorded                   | When the set-up of the database tests failed, no test was reported at all, so the script had no failure to record. The cases would have said "Not run" without the reason                                                                                                                                                                                   | Fixed. A part that reports no test, or ends with an error of its own, is a failure with its message                                                                 |
| DEF-36-03 | UAT-1A-57 | Major    | Developer    | First complete run of P36                                                         | The restore rehearsals reported that a restored database differed from the original. It did not: tables, records and rules were the same. The check sorted the rules before it took out the brackets that the database writes differently after a restore, so the same rules came in another order                                                          | Fixed. The check sorts them after that. Its strictness is the same: each rule and record is still compared                                                          |
| DEF-36-04 | UAT-1A-27 | Minor    | Developer    | First complete run of P36                                                         | A test measured the Board overview before its totals had arrived. Here it failed, but a test that measures an unfinished page can also pass without proof                                                                                                                                                                                                   | Fixed. Every test of screen size and keyboard order now waits until the whole page is there                                                                         |
| DEF-36-05 | UAT-1A-61 | Major    | Developer    | First complete run of P36                                                         | That failed test was listed, but no case named it, so the case about usability still said "Passed"                                                                                                                                                                                                                                                          | Fixed. The case names it, and a failed test that no failed case shows now counts as blocking                                                                        |
| DEF-36-06 | UAT-1A-27 | Major    | Developer    | Second complete run of P36, in the engine of Safari                               | After a decision, the message at the top of the page waited two seconds for the page to be redrawn. A slower device needed about six, so the item disappeared and nothing said what had happened                                                                                                                                                            | Fixed. The message waits until the page is redrawn, however long that takes. The test now holds the page back for more than four seconds                            |
| DEF-36-07 | UAT-1A-61 | Major    | Developer    | Second complete run of P36                                                        | The register did not count that failure as blocking, because an older minor defect about something else was open for the same case                                                                                                                                                                                                                          | Fixed. Only a defect that is written down as the reason of the failure can rate it                                                                                  |
| DEF-37-01 | UAT-1A-42 | Minor    | Developer    | Tests of the settings for a server, in P37                                        | A database address that is empty or cannot be read stopped the start with "Invalid URL" only. It did not name the setting, and the error carried the address itself                                                                                                                                                                                         | Fixed. The setting is named, without its value. Covered by tests/unit/operations.test.ts                                                                            |
| DEF-37-02 | UAT-1A-71 | Major    | Developer    | First rehearsal of the alerts, in P37                                             | The new monitor did not count errors that the web framework writes in its own form, so a failing database led to no alert about errors                                                                                                                                                                                                                      | Fixed. Both forms are counted. The rehearsal causes it with a database that is switched off                                                                         |
| DEF-37-03 | UAT-1A-70 | Major    | Developer    | After the first complete run of P37, when the tests of the backup followed others | One record whose file has a name that storage cannot have made the whole backup fail, so nobody would have had one                                                                                                                                                                                                                                          | Fixed. That file is counted as missing, the rest is kept, and the alert says so. When storage itself does not answer, the backup still fails                        |
| DEF-38-01 | UAT-1A-06 | Minor    | Developer    | First complete run of P38                                                         | Two tests of renewals each chose a year by chance out of the same 14. When both chose one year, the database refused a second set of approved dues, as it should, and the test failed                                                                                                                                                                       | Fixed. Each test has years of its own. The rule of the database and the checks did not change                                                                       |
| DEF-38-02 | UAT-1A-77 | Major    | Developer    | Reading the code for the plan of P38                                              | A Membership Director could invite a person to a record at any time, also before the totals of a move were signed. The runbook alone forbade it                                                                                                                                                                                                             | Fixed. Invitations are closed unless a setting opens them, and staging and production refuse that setting for now                                                   |
| DEF-39-01 | UAT-1A-16 | Major    | Product lead | While the member guide was written, in P39                                        | A member who switched on two-step verification and lost both the phone and the backup codes stays locked out. The reset with two approvals is offered for staff and Board accounts only. Since 26 December 2026 the sign-in page sends members to Membership. The product lead decided that nothing else changes, so Membership can answer but cannot reset | **Open**                                                                                                                                                            |
| DEF-39-02 | UAT-1A-70 | Major    | Product lead | When the staging guide was practised in a clean copy, in P39                      | While no storage service is connected, which is so on every server today, the backup command stops with "unexpected" and saves nothing, not even the records. The rehearsals used the settings of the development computer                                                                                                                                  | Fixed. Without a storage service the records are backed up. Files that they name are counted as missing, which ends the command with an error and tells the monitor |
| DEF-39-03 | UAT-1B-12 | Minor    | Developer    | In a picture of the Board guide, in P39                                           | On "Minutes and decisions" the button breaks the word "Download" over two lines on a screen of middle width                                                                                                                                                                                                                                                 | **Open**                                                                                                                                                            |
| DEF-S1-01 | UAT-1A-85 | Minor    | Developer    | While the email service was connected, in S1                                      | The link to confirm a new address was made again at every attempt to send it. If the answer to the first attempt was lost but the email arrived, its link no longer worked                                                                                                                                                                                  | Fixed. The link is the same at every attempt. Covered by tests/integration/handovers.test.ts                                                                        |

The severities are explained in [uat.md](uat.md).

## Tests that did not run

Every test that the run skipped, with the reason that the test gives.

| Test                                                                                         | Reason                                                                   |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| tests/e2e/accessibility.spec.ts [webkit] > high contrast colours leave every button an edge  | Only Chromium can imitate the high contrast of Windows                   |
| tests/unit/cutover.test.ts > is the paper in docs, with evidence that exists                 | It compares the papers that this run writes, so it runs right after them |
| tests/unit/readiness.test.ts > is on paper exactly as it is here                             | It compares the papers that this run writes, so it runs right after them |
| tests/unit/release-comparison.test.ts > are exactly as the records give them                 | It compares the papers that this run writes, so it runs right after them |
| tests/unit/release-comparison.test.ts > claims nothing that the other records do not support | It compares the papers that this run writes, so it runs right after them |
| tests/unit/uat.test.ts > are in the register exactly as the recorded results give them       | It compares the papers that this run writes, so it runs right after them |
| tests/unit/uat.test.ts > name tests, pictures and invented records that exist                | It compares the papers that this run writes, so it runs right after them |

## Tests that were tried more than once

A test that passed only when it was tried again counts as failed.

None.

## Runs

Every whole run since P36, also those that failed.

| Run                      | Commit               | Fingerprint      | Passed | Failed | Skipped |
| ------------------------ | -------------------- | ---------------- | ------ | ------ | ------- |
| 2026-12-26T14:39:35.939Z | 32711c2 with changes | 0ecc539b2f10270d | 1878   | 5      | 4       |
| 2026-12-26T15:01:53.904Z | 32711c2 with changes | 049fe2d3d5ff3035 | 1883   | 1      | 4       |
| 2026-12-26T15:23:16.534Z | 32711c2 with changes | ddcd0b92e5abc9f5 | 1884   | 0      | 4       |
| 2026-12-26T16:38:09.362Z | 0ec84c8 with changes | 96a85801b895aa08 | 2040   | 3      | 4       |
| 2026-12-26T17:10:42.613Z | 0ec84c8 with changes | 4cd79f9e7f5c59ef | 2043   | 2      | 4       |
| 2026-12-26T17:35:00.337Z | 0ec84c8 with changes | 4cd79f9e7f5c59ef | 2045   | 0      | 4       |
| 2026-12-26T19:06:07.155Z | 1273cea with changes | 10fc8ec7ef8d2874 | 2111   | 3      | 5       |
| 2026-12-26T19:31:22.501Z | 1273cea with changes | b49a72d367fb05a1 | 2114   | 0      | 5       |
| 2026-12-26T20:46:15.701Z | 5c6a6d8 with changes | 0c3369a4b97a34ee | 2176   | 1      | 5       |
| 2026-12-26T21:09:35.409Z | 5c6a6d8 with changes | 0574d7362fd97055 | 2177   | 0      | 5       |
| 2026-12-26T21:53:32.743Z | 15f1bb2 with changes | 80b21b011de1ff61 | 2181   | 0      | 5       |
| 2026-12-26T22:35:53.292Z | 31c8e79 with changes | 2bc51685b88d04b0 | 2197   | 0      | 7       |
| 2026-12-27T13:53:53.330Z | 6998e0d with changes | 84979fb37b592916 | 2221   | 9      | 7       |
| 2026-12-27T14:31:30.883Z | 6998e0d with changes | 7d9bad92704ad748 | 2227   | 4      | 7       |
| 2026-12-27T14:54:30.648Z | 6998e0d with changes | 7d9bad92704ad748 | 2227   | 4      | 7       |
| 2026-12-27T15:23:16.921Z | 6998e0d with changes | c10905b46d76ec6b | 2228   | 3      | 7       |
| 2026-12-27T15:44:53.919Z | 6998e0d with changes | c10905b46d76ec6b | 2231   | 0      | 7       |
| 2026-12-27T18:25:48.260Z | 4856274 with changes | 1941cb31915affd3 | 2255   | 7      | 7       |
| 2026-12-27T18:52:05.677Z | 4856274 with changes | 4d744583038f517d | 2262   | 0      | 7       |
| 2026-12-27T19:42:05.908Z | 8f606d2 with changes | 367c110ecb027850 | 2296   | 6      | 7       |
| 2026-12-27T20:12:04.803Z | 8f606d2 with changes | 0a939feea2ccf416 | 2302   | 0      | 7       |

## Failures

Every failure of any run of this suite since P24, also after it was corrected.

| Run                      | Test                                                                                                                                            | What it said                                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 2026-12-25T13:10:23.667Z | tests/integration/register.test.ts > sends no invoice, reminder or unpaid line to somebody in the register                                      | Error: overlaps                                                                                                      |
| 2026-12-25T13:10:23.667Z | tests/integration/register.test.ts > refuses a register with somebody who already has an invoice for that year                                  | Error: overlaps                                                                                                      |
| 2026-12-25T13:10:23.667Z | tests/e2e/portal.spec.ts > membership_director opens only its own pages, and its menu matches                                                   | Error: membership_director /staff                                                                                    |
| 2026-12-25T13:10:23.667Z | tests/e2e/portal.spec.ts > finance_support opens only its own pages, and its menu matches                                                       | Error: finance_support /staff                                                                                        |
| 2026-12-25T13:18:24.217Z | tests/integration/security.test.ts > are refused for every role and kind, and the owner is allowed by role                                      | TestTimeoutError: Test timed out in 5000ms.                                                                          |
| 2026-12-25T19:44:49.888Z | tests/e2e/payments.spec.ts > nothing can be paid where online payment is switched off                                                           | Error: expect(locator).toBeVisible() failed                                                                          |
| 2026-12-25T19:44:49.888Z | tests/e2e/safety.spec.ts > no address that changes something accepts a request from another website                                             | Error: /api/guest-certificate from https://attacker.example                                                          |
| 2026-12-26T06:17:30.319Z | tests/integration/renewals.test.ts > holds only the approved details of unpaid people, and is recorded with its reason                          | AssertionError: expected '\ufeffName,Email,Phone,Chapter status…' not to match /INV-\|NGN\|20000\|200\.00/           |
| 2026-12-26T06:17:30.319Z | tests/e2e/payments.spec.ts > a member pays online, and only the provider can confirm it                                                         | Error: expect(locator).toBeVisible() failed                                                                          |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > makes an address wait after many forged notices, and never a busy provider                                  | AssertionError: expected Set{ 401, 429 } to deeply equal Set{ 401 }                                                  |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > saves the notice and its job together, so that an interruption loses neither                                | AssertionError: expected 429 to be 503 // Object.is equality                                                         |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > never comes from the notice itself                                                                          | AssertionError: expected 429 to be 200 // Object.is equality                                                         |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers wrong_amount                                                            | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers wrong_currency                                                          | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers failed                                                                  | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold for a reference that the portal never made                                                        | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold for a refund or a dispute, and nothing for what does not matter                                   | AssertionError: expected 429 to be 200 // Object.is equality                                                         |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when the person comes back first, and the notice follows                                                    | AssertionError: expected [] to deeply equal [ 'posted' ]                                                             |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when notice, page and worker all come at once                                                               | TypeError: Cannot read properties of undefined (reading 'id')                                                        |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when a success comes after a failure, and the held notice closes by itself                                  | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > between the answer and the payment leave nothing half done, and are made good                               | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                            |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > of the provider are waited out, and the worker finds a notice whose job gave up                             | AssertionError: expected [] to deeply equal [ 'provider_silent' ]                                                    |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is held when the same invoice was paid twice, also at the same moment                                       | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is held when a transfer covered the invoice, or it was cancelled                                            | AssertionError: expected [] to deeply equal [ 'held' ]                                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > only passes on what the provider says, and keeps the reason                                                 | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                            |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is only for the Finance Director, with a reason, and never for a held amount                                | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                            |
| 2026-12-26T08:34:16.514Z | tests/e2e/portal.spec.ts > a member sees their own account and no invented figures                                                              | Error: expect(locator).toContainText(expected) failed                                                                |
| 2026-12-26T11:26:03.989Z | tests/e2e/access.spec.ts > staff without two-step verification are held back                                                                    | Error: expect(locator).toBeEmpty() failed                                                                            |
| 2026-12-26T14:39:35.939Z | tests/unit/project-records.test.ts > gives every requirement one owner, phase and test ID                                                       | AssertionError: docs/evidence/p36/recovery.md: expected false to be true // Object.is equality                       |
| 2026-12-26T14:39:35.939Z | scripts/rehearse-migration.ts > the backup restores to exactly what was there before                                                            | the backup restores to exactly what was there before                                                                 |
| 2026-12-26T14:39:35.939Z | scripts/rehearse-migration.ts > a backup taken afterwards restores in full                                                                      | a backup taken afterwards restores in full                                                                           |
| 2026-12-26T14:39:35.939Z | scripts/rehearse-recovery.ts > the restored records and rules are identical                                                                     | the restored records and rules are identical                                                                         |
| 2026-12-26T14:39:35.939Z | tests/e2e/accessibility.spec.ts > text at double size, and long names with accents, still fit on /board                                         | Error: expect(received).toBeGreaterThan(expected)                                                                    |
| 2026-12-26T15:01:53.904Z | tests/e2e/accessibility.spec.ts [webkit] > after a decision the page says what happened, and the keyboard goes there                            | Error: expect(locator).toBeVisible() failed                                                                          |
| 2026-12-26T16:38:09.362Z | tests/integration/records.test.ts > lets the app delete only sign-in records, and never change history                                          | AssertionError: expected 57 to be 56 // Object.is equality                                                           |
| 2026-12-26T16:38:09.362Z | tests/e2e/accessibility.spec.ts [webkit] > an answer that arrives before the page is redrawn is told in words                                   | Test timeout of 30000ms exceeded.                                                                                    |
| 2026-12-26T16:38:09.362Z | tests/e2e/account.spec.ts > staging and production refuse a database that holds test accounts                                                   | Error: expect(received).toContain(expected) // indexOf                                                               |
| 2026-12-26T17:10:42.613Z | tests/e2e/accessibility.spec.ts [webkit] > after a decision the page says what happened, and the keyboard goes there                            | Test timeout of 30000ms exceeded.                                                                                    |
| 2026-12-26T17:10:42.613Z | tests/e2e/portal.spec.ts > protected pages fit every screen size                                                                                | Test timeout of 30000ms exceeded.                                                                                    |
| 2026-12-26T19:06:07.155Z | tests/unit/project-records.test.ts > gives every requirement one owner, phase and test ID                                                       | AssertionError: docs/evidence/p36/cutover.md: expected false to be true // Object.is equality                        |
| 2026-12-26T19:06:07.155Z | tests/unit/readiness.test.ts > claims nothing that the other records do not support                                                             | AssertionError: docs/evidence/p36/cutover.md: expected false to be true // Object.is equality                        |
| 2026-12-26T19:06:07.155Z | tests/e2e/renewals.spec.ts > an existing member claims their record, renews, pays and keeps the Chapter ID                                      | Error: Failed query: update "fee_schedule" set "status" = $1, "approved_at" = $2 where "fee_schedule"."id" = $3      |
| 2026-12-26T20:46:15.701Z | tests/unit/module-boundaries.test.ts > allows modules only through their public entry                                                           | TestTimeoutError: Test timed out in 30000ms.                                                                         |
| 2026-12-27T13:53:53.330Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(8) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T13:53:53.330Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ …(7) ] to deeply equal []                                                                 |
| 2026-12-27T13:53:53.330Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ …(7) ] to deeply equal []                                                                 |
| 2026-12-27T13:53:53.330Z | tests/unit/release-comparison.test.ts > list every folder of evidence, and none that is gone                                                    | AssertionError: expected [ 'p04', 'p05', 'p06', 'p08', …(28) ] to deeply equal [ 'p04', 'p05', 'p06', 'p08', …(29) ] |
| 2026-12-27T13:53:53.330Z | tests/integration/records.test.ts > covers every table and role, and is created once                                                            | AssertionError: expected [ 'activation_request' ] to deeply equal []                                                 |
| 2026-12-27T13:53:53.330Z | tests/e2e/account.spec.ts > staging and production refuse a database that holds test accounts                                                   | Error: src/worker/index.ts                                                                                           |
| 2026-12-27T13:53:53.330Z | tests/e2e/portal.spec.ts > membership_director opens only its own pages, and its menu matches                                                   | Error: membership_director /staff/membership/activation                                                              |
| 2026-12-27T13:53:53.330Z | tests/e2e/portal.spec.ts > membership_support opens only its own pages, and its menu matches                                                    | Error: membership_support /staff/membership/activation                                                               |
| 2026-12-27T13:53:53.330Z | tests/e2e/safety.spec.ts > damaged requests get a short answer without details of the server                                                    | Error: /api/activate                                                                                                 |
| 2026-12-27T14:31:30.883Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(6) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T14:31:30.883Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ …(5) ] to deeply equal []                                                                 |
| 2026-12-27T14:31:30.883Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ …(5) ] to deeply equal []                                                                 |
| 2026-12-27T14:31:30.883Z | tests/e2e/accessibility.spec.ts [webkit] > a slow page says that it is loading, and later offers to try again                                   | Error: expect(page).toHaveURL(expected) failed                                                                       |
| 2026-12-27T14:54:30.648Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(3) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T14:54:30.648Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T14:54:30.648Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T14:54:30.648Z | tests/e2e/accessibility.spec.ts [webkit] > a slow page says that it is loading, and later offers to try again                                   | Error: expect(page).toHaveURL(expected) failed                                                                       |
| 2026-12-27T15:23:16.921Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(3) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T15:23:16.921Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T15:23:16.921Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T18:25:48.260Z | tests/unit/guides.test.ts > docs/handover/README.md has no dead link                                                                            | AssertionError: expected [ '../evidence/p36/staging.md' ] to deeply equal []                                         |
| 2026-12-27T18:25:48.260Z | tests/unit/project-records.test.ts > gives every requirement one owner, phase and test ID                                                       | AssertionError: docs/evidence/p36/staging.md: expected false to be true // Object.is equality                        |
| 2026-12-27T18:25:48.260Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(2) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T18:25:48.260Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ Array(1) ] to deeply equal []                                                             |
| 2026-12-27T18:25:48.260Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ Array(1) ] to deeply equal []                                                             |
| 2026-12-27T18:25:48.260Z | tests/unit/release-comparison.test.ts > docs/release-evidence.md has no dead link and does not claim that all is finished                       | AssertionError: expected [ 'docs\evidence\p36\staging.md' ] to deeply equal []                                       |
| 2026-12-27T18:25:48.260Z | tests/e2e/account.spec.ts > staging and production refuse a database that holds test accounts                                                   | Error: expect(received).toContain(expected) // indexOf                                                               |
| 2026-12-27T19:42:05.908Z | tests/unit/release-comparison.test.ts > calls nothing delivered without acceptance, its decisions and its services                              | AssertionError: expected [ …(3) ] to deeply equal [ Array(1) ]                                                       |
| 2026-12-27T19:42:05.908Z | tests/unit/release-comparison.test.ts > calls a service connected only with a day, a proof and its decision                                     | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T19:42:05.908Z | tests/unit/release-comparison.test.ts > defers nothing without a written decision                                                               | AssertionError: expected [ …(2) ] to deeply equal []                                                                 |
| 2026-12-27T19:42:05.908Z | tests/integration/records.test.ts > covers every table and role, and is created once                                                            | AssertionError: expected [ 'support_request' ] to deeply equal []                                                    |
| 2026-12-27T19:42:05.908Z | scripts/rehearse-operations.ts > a database of staging is refused by the portal, the worker and the migration once it holds an invented account | a database of staging is refused by the portal, the worker and the migration once it holds an invented account       |
| 2026-12-27T19:42:05.908Z | tests/e2e/account.spec.ts > staging and production refuse a database that holds test accounts                                                   | Error: expect(received).toContain(expected) // indexOf                                                               |
