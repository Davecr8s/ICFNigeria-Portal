# Requirements register and intake plan (P00)

**Status:** accepted by the product lead on 24 December 2026. **ICF Nigeria has not accepted it yet** (section 10), and no
feature work starts until it does (D26).
**Scope authority:** Technical Proposal, 23 December 2026 (13 pages). References look like `§4A p5`.
**Supporting evidence:** three discovery submissions from the Membership Director (8 Dec), Finance Director (11 Dec) and
Education Director (22 Dec). Marked `DM`, `DF` and `DE`. Discovery explains a need; it does not widen the proposal.

## 1. Workspace findings on 24 December 2026

| Item                 | Finding                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Framework            | Next.js 16, React 19, TypeScript 6. One application plus a background worker                                                       |
| Runtime and packages | Node.js 24, npm with a lockfile                                                                                                    |
| Data                 | PostgreSQL 17 locally, Drizzle migrations. Tables exist only for accounts, roles, audit and jobs                                   |
| Repository           | Git, branch `main`, one local commit. No remote, so CI has never run                                                               |
| Built so far         | Technical foundation only. No membership, finance, education or governance feature                                                 |
| Hosting              | None chosen. The invoice budgets for a VPS; the proposal says hosting follows an infrastructure inspection, which has not happened |

### Missing sources

- Evidence that the Board approved the proposal. The document itself _requests_ approval (§12 p13).
- Discovery input from the President, Secretary, IT or website custodian, and a privacy lead.
- Master List, Global report, payment history, bank statement, settlement, Zoom and attendance samples.
- Fee schedule, membership rules, certificate template, brand guidelines and current website details.

## 2. Requirements matrix

**Status:** `Ready` has no undecided question of its own, though it may build on requirements that do. `Waiting` needs the listed decision (section 5). `Partial` has a tested base in the
foundation but is not delivered. Requirement-to-requirement dependencies use IDs; `D` numbers are decisions.
Steps are playbook steps. Every acceptance scenario uses synthetic data.

### MEM: membership and identity

| ID     | Requirement                                                                                                        | Source            | Stakeholder           | Depends on               | Release | Steps         | Acceptance scenario                                                                                                                             | Status  |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ----------------- | --------------------- | ------------------------ | ------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| MEM-01 | Online application with profile, credentials, documents and verified email                                         | §4A p5, DM        | Applicant, Membership | SEC-01, SEC-07, D05      | 1A      | P10           | An applicant with a verified email submits once, sees a reference and "pending"; a repeat submission creates nothing new                        | Partial |
| MEM-02 | New application alerts Membership by email and in a work queue                                                     | §4A p5, DM        | Membership            | MEM-01, OPS-05, D18      | 1A      | P10           | One submission produces one queue item and one email, even if the job is retried                                                                | Partial |
| MEM-03 | Eligibility review: approve, decline or request information, with a reason                                         | §4A p5, DM        | Membership            | MEM-01, SEC-03, D10, D15 | 1A      | P11           | Director requests information, applicant replies, Director approves; all three steps show person, time and reason. Support staff cannot approve | Partial |
| MEM-04 | Activate only when approved, paid and all agreed conditions are met; then send receipt and welcome                 | §4A p5            | Applicant, Membership | MEM-03, FIN-05, D03      | 1A      | P15, P18, P19 | Approval alone and an unverified payment both leave the applicant inactive; verified full payment activates once                                | Partial |
| MEM-05 | Permanent, unique Chapter ID, unchanged by tier, credential, renewal or Global changes                             | §4B p5, §4 p6, DM | Membership, IT        | D06                      | 1A      | P07, P12, P13 | A member gains a Global ID, changes tier and renews; the Chapter ID and history stay the same                                                   | Partial |
| MEM-06 | Optional Global ID, unique once verified; eligible members without one keep their Chapter ID                       | §4B p5, §8 p9, DM | Membership            | MEM-05                   | 1A      | P07, P13      | Linking one verified Global ID to a second member is refused                                                                                    | Partial |
| MEM-07 | Import dated Global reports to a holding area; compare validity, ID and eligibility; never overwrite local records | §4B p5, DM        | Membership            | MEM-06, SEC-02, D04      | 1A      | P12           | Importing the same report twice changes nothing; a changed validity date appears for review, not as an edit                                     | Partial |
| MEM-08 | Review queue for missing, unmatched, conflicting or duplicate identities; no merge on name or email alone          | §4B p5, §8 p9, DM | Membership            | MEM-07, SEC-03           | 1A      | P12, P13      | Two people with the same name stay separate until an authorised person decides with a reason                                                    | Partial |
| MEM-09 | Separate Global status, Chapter status and billing status, with history                                            | §4 p6             | Membership, Finance   | MEM-05, D03, D28         | 1A      | P07, P13      | An unpaid Global affiliate shows valid Global status, no active Chapter membership and dues outstanding                                         | Partial |
| MEM-10 | Correct tier and dues proposed from approved rules and verified evidence                                           | §4B p5, DM        | Membership            | MEM-07, FIN-01, D02      | 1A      | P15, P16      | Members with valid and expired Global status get the tiers in the approved table; unknown status is held                                        | Partial |
| MEM-11 | Self-service renewal showing status, dues, balance and renewal date                                                | §4B p5, DM        | Member                | MEM-10, FIN-04, D03      | 1A      | P16, P19      | A member renews without staff help and sees the new term, receipt and zero balance                                                              | Partial |
| MEM-12 | Renewal reminders that stop after payment or approved exemption                                                    | §4B p5, DM        | Membership, Member    | MEM-11, OPS-05, D24      | 1A      | P16           | A reminder already queued when payment is verified is not sent                                                                                  | Partial |
| MEM-13 | Self-service edits to contact details, photo, biography, niche, LinkedIn and location                              | §4C p5, DM        | Member                | SEC-02, SEC-07, D05      | 1A      | P14           | A member changes these fields at once; birthday stays optional and hidden                                                                       | Partial |
| MEM-14 | Changes to credentials, Global affiliation, eligibility or tier need Membership approval                           | §4C p5, DM        | Membership            | MEM-13, SEC-03           | 1A      | P13, P14      | A direct request to change a tier is refused; a credential change waits in the queue with the old value shown                                   | Partial |
| MEM-15 | Member-only directory of approved professional details with contact privacy                                        | §4C p5, DM        | Member                | MEM-13, D05              | 1A      | P14           | Active members can search; lapsed members and visitors cannot; a hidden phone number is absent from the server response                         | Partial |
| MEM-16 | Membership dashboard: outstanding dues, status, renewals, applications, growth                                     | §2 p3, §7 p8, DM  | Membership            | MEM-09, FIN-04           | 1A      | P22           | Every total equals the records listed when it is opened                                                                                         | Partial |
| MEM-17 | Targeted export of unpaid members for follow-up, including WhatsApp checks                                         | §2 p3, DM         | Membership            | MEM-16, SEC-05, D24      | 1A      | P16, P22      | Export contains only the filtered members and is recorded. The portal never edits a WhatsApp group                                              | Partial |
| MEM-18 | Progressive completion of incomplete legacy profiles                                                               | §2 p3, DM         | Membership, Member    | MEM-13, MIG-03, D05      | 1A      | P14, P23      | An imported member with missing fields sees tasks to complete; no value is invented                                                             | Partial |
| MEM-19 | Access to relevant member resources                                                                                | §3 p4, DM         | Member                | SEC-02, D23              | 1B      | P33           | Active members can open a published resource; others cannot                                                                                     | Waiting |

### FIN: finance

| ID     | Requirement                                                                                               | Source         | Stakeholder         | Depends on               | Release | Steps              | Acceptance scenario                                                                                           | Status  |
| ------ | --------------------------------------------------------------------------------------------------------- | -------------- | ------------------- | ------------------------ | ------- | ------------------ | ------------------------------------------------------------------------------------------------------------- | ------- |
| FIN-01 | Versioned, approved fee schedule                                                                          | §5 p6, §8 p9   | Finance, Membership | SEC-03, D02              | 1A      | P15                | A new version affects only later invoices; an unapproved version cannot be used                               | Partial |
| FIN-02 | Unchangeable invoice with rate, year, currency, amount and unique reference                               | §5 p6          | Finance             | FIN-01                   | 1A      | P15                | Changing the fee table leaves an issued invoice untouched; corrections void and reissue                       | Partial |
| FIN-03 | Configurable, itemised payment purposes besides dues                                                      | §5 p6, DF      | Finance             | FIN-02                   | 1A      | P15                | Paying for another purpose never activates or renews membership                                               | Partial |
| FIN-04 | Beneficiary, payer or company, purpose and instalment status on every payment; correct balance shown      | §5 p6, DF      | Finance, Member     | FIN-02                   | 1A      | P15, P17, P19, P20 | A company pays for a named member; records show both, the purpose and "part" or "full"                        | Partial |
| FIN-05 | Server-side gateway confirmation checked against invoice, reference, amount and currency                  | §5 p6          | Finance             | FIN-04, D09              | 1A      | P17, P18           | A browser "success" page alone changes nothing; a wrong amount is held                                        | Partial |
| FIN-06 | Each transaction posts once; duplicate, late or mismatched notices are flagged                            | §5 p6-7        | Finance             | FIN-05                   | 1A      | P18, P19, P20      | Ten simultaneous copies of one signed notice create one posting; a forged one is rejected                     | Partial |
| FIN-07 | Part payments and incorrect amounts follow approved rules                                                 | §5 p7, DF      | Finance             | FIN-06, D07              | 1A      | P19                | A part payment shows the exact balance and holds activation as the rule states                                | Partial |
| FIN-08 | Unidentified transfers queued, matched with evidence, then approved by the Finance Director and President | §5 p6, DF      | Finance, President  | FIN-04, SEC-03, D08, D27 | 1A      | P20                | A company transfer stays unallocated until two different approved people accept it; one person cannot do both | Partial |
| FIN-09 | Refunds, chargebacks and reversals as separate approved entries linked to the original                    | §5 p7          | Finance             | FIN-06, D07              | 1A      | P19                | A reversal restores the balance; the original entry is unchanged and still visible                            | Partial |
| FIN-10 | Receipt for each verified payment, distinct from bank settlement                                          | §5 p6, DM      | Member, Finance     | FIN-06                   | 1A      | P21                | Only the beneficiary and authorised staff can open a receipt; it does not claim funds reached the bank        | Partial |
| FIN-11 | Import settlements and bank statements; match gross, deductions, net, reference and date                  | §5 p6          | Finance             | FIN-06, D09              | 1A      | P21                | A synthetic batch reconciles to the bank net to the kobo; any difference appears as an exception              | Partial |
| FIN-12 | Searchable payment list and export with every field in §5                                                 | §5 p7, DF      | Finance             | FIN-10, SEC-05           | 1A      | P21, P22           | Export totals equal the screen and ledger; text starting with `=` is made harmless in spreadsheets            | Partial |
| FIN-13 | Bank entries enriched through a common reference; bank narration tested, not promised                     | §5 p7, DF      | Finance             | FIN-11, D25              | 1A      | P21                | The reconciliation report shows member, purpose and part or full status beside each matched bank line         | Partial |
| FIN-14 | Finance dashboard: dues, balances, failed payments and exceptions                                         | §7 p8, §10 p11 | Finance             | FIN-08, FIN-11           | 1A      | P22                | Every total equals the entries behind it                                                                      | Partial |

### EDU: education

| ID     | Requirement                                                                                                    | Source    | Stakeholder         | Depends on               | Release | Steps    | Acceptance scenario                                                                              | Status  |
| ------ | -------------------------------------------------------------------------------------------------------------- | --------- | ------------------- | ------------------------ | ------- | -------- | ------------------------------------------------------------------------------------------------ | ------- |
| EDU-01 | Draft events with host, times, registration, attendance rules and certificate template; publish after approval | §6 p7     | Education           | SEC-02, D12              | 1B      | P26      | An unapproved event is not visible; times show correctly for Lagos and another time zone         | Waiting |
| EDU-02 | Event calendar with visibility set by policy                                                                   | §6 p7     | Member, public      | EDU-01, D12              | 1B      | P26      | Members and visitors each see only what the policy allows                                        | Waiting |
| EDU-03 | Registration with Chapter ID and verified email; approved non-members; confirmation and joining details        | §6 p7, DE | Member, Education   | EDU-01, OPS-05, D12      | 1B      | P26      | Registering twice keeps one registration; a non-member gets no Chapter record                    | Waiting |
| EDU-04 | Keep Zoom identifiers; automate creation or registration only where the account supports it; show failed syncs | §6 p7, DE | Education           | EDU-03, D13              | 1B      | P27      | A simulated Zoom failure appears in a queue and retries without duplicating a registration       | Waiting |
| EDU-05 | Attendance import by approved integration or controlled CSV                                                    | §6 p7, DE | Education           | EDU-03, D13              | 1B      | P27      | The CSV route works with Zoom integration switched off; importing a file twice changes nothing   | Waiting |
| EDU-06 | Match attendance; combine repeat joins fairly; send mismatches to review                                       | §6 p7, DE | Education           | EDU-05, D11              | 1B      | P28      | Overlapping joins are not counted twice; an unknown email waits for review                       | Waiting |
| EDU-07 | Eligibility from the approved threshold, exceptions with reasons, then approval of the batch                   | §6 p7     | Education, approver | EDU-06, SEC-03, D11      | 1B      | P28, P29 | Registered but absent is never eligible; nothing is issued before approval                       | Waiting |
| EDU-08 | Branded certificate with unique ID, delivered securely and kept in the member's dashboard                      | §6 p7, DE | Member, Education   | EDU-07, SEC-07, D11, D22 | 1B      | P29      | A retried job issues one certificate; another member cannot open it                              | Waiting |
| EDU-09 | Controlled certificate correction, reissue and revocation                                                      | §6 p7     | Education           | EDU-08, D11              | 1B      | P29      | A corrected certificate links to the old one, which shows as replaced                            | Waiting |
| EDU-10 | Reports for registration, attendance, eligibility and issued certificates                                      | §6 p7     | Education           | EDU-08                   | 1B      | P30      | Totals match one realistic test webinar covering repeat, late, absent and mismatched-email cases | Ready   |
| EDU-11 | Never infer or award continuing coach education (CCE) credit automatically                                     | §6 p8     | Education           | EDU-07, D11              | 1B      | P29      | A certificate shows credit wording only when it was entered with authorisation                   | Waiting |

### GOV: governance and oversight

| ID     | Requirement                                                                            | Source             | Stakeholder          | Depends on                  | Release | Steps | Acceptance scenario                                                                     | Status  |
| ------ | -------------------------------------------------------------------------------------- | ------------------ | -------------------- | --------------------------- | ------- | ----- | --------------------------------------------------------------------------------------- | ------- |
| GOV-01 | Essential Board totals: growth, active and lapsed, backlog, dues, balances, exceptions | §7 p8, §10 p11, DM | President, Board     | MEM-16, FIN-14              | 1A      | P22   | A Board member sees totals but cannot open, change or export a person's record          | Partial |
| GOV-02 | Board totals for event participation and certificate completion                        | §7 p8              | President, Board     | GOV-01, EDU-10              | 1B      | P33   | Figures match the Education reports for the same period                                 | Ready   |
| GOV-03 | Restricted minutes register with date, owner, status and version                       | §7 p8, DE          | Secretary, Board     | SEC-02, SEC-07, D14         | 1B      | P31   | A member with the direct file address is refused; earlier versions remain               | Waiting |
| GOV-04 | Decision register for membership and other approvals                                   | §7 p8, DE          | Secretary, Board     | MEM-03, D10                 | 1B      | P31   | A decision shows date, owner, status and version without exposing private evidence      | Waiting |
| GOV-05 | Approve and revoke staff access, ending sessions at once                               | §7 p8, §10 p11, DE | President, Secretary | SEC-01, SEC-02, SEC-03, D15 | 1A      | P08   | A revoked officer's open browser is refused on the next request                         | Partial |
| GOV-06 | Leadership handover: new individual accounts, transferred cases, preserved history     | §7 p8, §2 p3, DE   | President, Secretary | GOV-05, D15                 | 1B      | P32   | Open cases move to the new officer; the previous officer's past actions keep their name | Waiting |

### SEC: security and privacy

| ID     | Requirement                                                                                                                | Source            | Stakeholder         | Depends on     | Release | Steps    | Acceptance scenario                                                                                   | Status  |
| ------ | -------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------- | -------------- | ------- | -------- | ----------------------------------------------------------------------------------------------------- | ------- |
| SEC-01 | Individual accounts, verified email, strong reset, secure sessions, rate limits, two-step verification for staff and Board | §9 p10            | All                 | OPS-05         | 1A      | P08      | Staff must complete two-step verification; a password reset ends other sessions                       | Partial |
| SEC-02 | Least privilege enforced on the server for pages, data, files, exports and approvals                                       | §7 p8, §9 p10, DM | All                 | SEC-01, D15    | 1A      | P08      | Every role is tried against every protected action; only the ratified matrix succeeds                 | Partial |
| SEC-03 | Protected audit of access, exports, roles, decisions, edits, payments and certificates                                     | §9 p10, DM        | All directorates    | SEC-01         | 1A      | P08      | Each listed action records person, time, target and reason; no app user can alter it                  | Partial |
| SEC-04 | Encrypted transport, suitable encryption for stored sensitive data, protected secrets                                      | §9 p10            | IT                  | OPS-01, D17    | 1A      | P34, P37 | HTTPS is enforced; storage and backups are encrypted; no secret reaches the browser                   | Waiting |
| SEC-05 | Exports limited by role and recorded                                                                                       | §7 p8, §9 p10, DM | Directors           | SEC-02, SEC-03 | 1A      | P22      | A President's export of personal data is refused by default; an allowed export is recorded            | Partial |
| SEC-06 | No card details stored; gateway-hosted checkout; payment secrets never sent to the browser                                 | §5 p7, §9 p10     | Finance             | FIN-05         | 1A      | P17, P34 | Database, logs and browser files contain no card data or secret key                                   | Partial |
| SEC-07 | Private files restricted by role, type-checked and scanned before use                                                      | §9 p10            | All                 | SEC-02, D19    | 1A      | P09      | A renamed program and a test virus file are blocked; expired links stop working                       | Partial |
| SEC-08 | Privacy notice, purposes, access and retention rules, corrections and data rights                                          | §9 p10            | Privacy lead        | D21            | 1A      | P10, P34 | A correction request is logged, assigned and completed; data past its limit follows the approved rule | Partial |
| SEC-09 | Agreed controller and processor roles, vendor contracts and hosting location                                               | §9 p10            | Privacy lead, Board | D17, D21       | 1A      | P34      | Each vendor holding personal data has a recorded decision before real data is used                    | Waiting |

### MIG: migration and continuity

| ID     | Requirement                                                                                             | Source  | Stakeholder             | Depends on             | Release | Steps    | Acceptance scenario                                                                                                    | Status  |
| ------ | ------------------------------------------------------------------------------------------------------- | ------- | ----------------------- | ---------------------- | ------- | -------- | ---------------------------------------------------------------------------------------------------------------------- | ------- |
| MIG-01 | Inventory sources, owners, completeness and lawful handling; begin with an anonymised sample            | §8 p9   | Membership, Finance     | D04, D21               | 1A      | P23      | Every source has an owner and field list; the sample contains no real identity                                         | Partial |
| MIG-02 | Map and clean fields; keep existing references; never invent records or dues                            | §8 p9   | Membership              | MIG-01, D05            | 1A      | P23      | Missing values stay missing and are listed                                                                             | Partial |
| MIG-03 | Repeatable dry run with counts, rejects, totals by period, file version and merge log                   | §8 p9   | Membership, Finance     | MIG-02, MEM-08, FIN-06 | 1A      | P23      | Two runs of one file give identical results; Finance agrees totals or each difference is explained                     | Partial |
| MIG-04 | Approved migration: backup, IDs, invitations, protected snapshot, final update and old system read-only | §8 p9   | Membership, Finance, IT | MIG-03, OPS-03, D17    | 1A      | P38      | A rehearsal completes and is rolled back; no payment posts twice                                                       | Partial |
| MIG-05 | January continuity: current renewal channel plus an interim register with unique references             | §10 p11 | Membership, Finance     | D01                    | 1A      | P16      | Every January renewal has a reference, beneficiary, payer, purpose, amount, part or full status, evidence and approval | Partial |
| MIG-06 | Import the interim register at cutover; reconcile and mark receipts already issued                      | §10 p11 | Finance, Membership     | MIG-05, MIG-04         | 1A      | P24, P38 | A renewal recorded in January appears once with one receipt; both directors approve closing the old route              | Partial |

### UX: experience

| ID    | Requirement                                                                                    | Source          | Stakeholder | Depends on  | Release | Steps    | Acceptance scenario                                                       | Status  |
| ----- | ---------------------------------------------------------------------------------------------- | --------------- | ----------- | ----------- | ------- | -------- | ------------------------------------------------------------------------- | ------- |
| UX-01 | Responsive on phone and desktop, keyboard usable, readable contrast, clear errors              | §9 p10, §11 p12 | All         | OPS-01      | 1A      | P04, P35 | Join, renew and staff review work at 320 px and by keyboard alone         | Partial |
| UX-02 | Usable on slow connections                                                                     | §9 p10          | Member      | UX-01, D20  | 1A      | P35      | Key pages meet an agreed load time on a simulated slow connection         | Partial |
| UX-03 | Visual match with the public website and approved brand                                        | §3 p4           | Board       | UX-01, D22  | 1A      | P04, P05 | The Board's nominee approves screens at three sizes                       | Waiting |
| UX-04 | Join, Renew, Member Login and event links from the public website, without copying member data | §3 p4           | Public, IT  | OPS-01, D17 | 1A      | P05      | Each website link reaches the right portal page; event links open with 1B | Partial |
| UX-05 | Separate member, staff and Board workspaces with clear next actions                            | §3 p4           | All         | SEC-02      | 1A      | P06      | Each role lands in its own area and sees only its tools                   | Partial |

### OPS: operations and assurance

| ID     | Requirement                                                                                    | Source               | Stakeholder      | Depends on  | Release | Steps    | Acceptance scenario                                                                      | Status  |
| ------ | ---------------------------------------------------------------------------------------------- | -------------------- | ---------------- | ----------- | ------- | -------- | ---------------------------------------------------------------------------------------- | ------- |
| OPS-01 | Separate development, staging and live environments, secrets and roles                         | §3 p4, §9 p10        | IT               | D17         | 1A      | P37      | A staging secret fails in live; staging holds no real personal data                      | Partial |
| OPS-02 | Infrastructure and website assessment before hosting is chosen                                 | §3 p4, §10 p11       | IT               | D17         | 1A      | P03      | A written assessment covers hosting, DNS, email and access, with a decision recorded     | Waiting |
| OPS-03 | Encrypted scheduled backups, agreed recovery targets and a successful restore                  | §9 p10               | IT, Board        | OPS-02, D20 | 1A      | P37      | Data and files are restored to an empty environment within the agreed time               | Partial |
| OPS-04 | Alerts for errors, failed jobs, payment mismatch, late notifications, integrations and backups | §9 p10               | IT               | OPS-02, D20 | 1A      | P37      | Each fault is triggered on staging and reaches a named person                            | Waiting |
| OPS-05 | Reliable background jobs and transactional email                                               | §3 p4                | All              | D18         | 1A      | P09      | An email outage delays messages without losing or repeating them; failures are visible   | Partial |
| OPS-06 | Named incident contact, escalation, rollback and support targets; payment outage drill         | §9 p10               | IT, Finance      | OPS-04, D20 | 1A      | P37, P38 | A simulated gateway outage is handled and recovered using the runbook                    | Partial |
| OPS-07 | Expected user volume confirmed and tested                                                      | §9 p10               | IT               | OPS-02, D20 | 1A      | P35, P37 | Staging handles the agreed renewal-day load                                              | Partial |
| OPS-08 | Agreed acceptance suite passes with no release-blocking defect                                 | §10 p11, §11 p12, DE | All directorates | D16         | 1A, 1B  | P24, P36 | Each requirement has recorded evidence; unrun tests are shown as unrun                   | Partial |
| OPS-09 | Formal sign-off by each owner, a qualified IT reviewer and the Board or its delegate           | §11 p12, DM          | Board            | OPS-08, D16 | 1A, 1B  | P25, P40 | No live date is set until every named sign-off is recorded                               | Partial |
| OPS-10 | Baselines before launch and measures after the first renewal cycle and webinar                 | §11 p12              | Directors        | D16, D29    | 1A, 1B  | P22, P39 | Each measure in §11 has a baseline, owner and review date                                | Waiting |
| OPS-11 | Guides, role training, technical handover and support arrangements                             | §12 p13              | All              | OPS-08      | 1A, 1B  | P39      | Another engineer rebuilds staging from the documents; staff complete their tasks unaided | Ready   |

## 3. Pain points mapped to controls

| Directorate           | Pain point today                                           | Control                                                   | Requirements                   |
| --------------------- | ---------------------------------------------------------- | --------------------------------------------------------- | ------------------------------ |
| Membership            | Checking by hand whether the right fee was paid            | Tier and dues set before payment from verified evidence   | MEM-07, MEM-10, FIN-01, FIN-02 |
| Membership            | Chasing underpayments                                      | Balance shown to the member; activation held; reminders   | FIN-07, MEM-12                 |
| Membership            | Waiting for Finance's list, then checking WhatsApp         | Live payment status and a targeted unpaid export          | MEM-16, MEM-17                 |
| Membership            | Incomplete master list                                     | Reviewed import, then members complete their own profiles | MIG-02, MIG-03, MEM-18         |
| Membership            | Checking the website for new join forms                    | Email alert and work queue                                | MEM-02                         |
| Finance               | Company payments that do not name the member               | Payer and beneficiary recorded separately                 | FIN-04, FIN-08                 |
| Finance               | Unclear purpose or part payment                            | Purpose, invoice reference and balance on every payment   | FIN-03, FIN-04, FIN-07         |
| Finance               | Unmatched transfers                                        | Unallocated queue and two-person approval                 | FIN-08, FIN-13                 |
| Education             | Scheduling and organising Zoom sessions by hand            | Events and registration, with automation where supported  | EDU-01, EDU-03, EDU-04         |
| Education             | Downloading and analysing attendance                       | Import, matching and exceptions-only review               | EDU-05, EDU-06                 |
| Education             | Issuing certificates by hand                               | Approved batch issue with unique IDs                      | EDU-07, EDU-08                 |
| Education, Governance | Leadership changes and visibility of minutes and approvals | Access handover, minutes and decision registers           | GOV-03 to GOV-06               |

## 4. Conflicts and tensions

| #   | Conflict                                                                                                                                                              | Recommended handling                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| C1  | Membership wants tested renewals before 1 January 2027. The proposal calls that a priority, not a promise, and no feature exists yet                                  | Run January on the current channel with the interim register (D01)                                                         |
| C2  | Education lists "membership approvals" among **Board decisions** in the portal. The proposal gives approval to the Membership Director and the Board read-only access | Built to the proposal ([record 13](decisions/0013-application-review.md)); the Board still has to confirm in writing (D10) |
| C3  | Finance will judge success by the **bank statement** showing member, purpose and part payment. The proposal says banks may not carry those details                    | Agree that the portal's reconciliation report meets the need (D25)                                                         |
| C4  | Finance names only itself for view, edit, approval and export. Membership wants payment status, and the proposal adds joint President approval                        | Share payment status, not the ledger; ratify joint approval (D08, D15)                                                     |
| C5  | Education names the President, VP and Membership Director as approvers, without saying one, any or all, and does not name Education                                   | Board confirms approvers and Education's own role (D11)                                                                    |
| C6  | Education wants webinars and certificates in the first release. The proposal places them in 1B                                                                        | Keep 1B; tell Education directly                                                                                           |
| C7  | Governance needs come from the Education Director's form. The President and Secretary have not responded                                                              | Short interview with both before P31 and P32 (D14, D15)                                                                    |
| C8  | Membership wants birthdays on record. The proposal makes them optional and restricted                                                                                 | Keep optional (D05)                                                                                                        |
| C9  | "Member resources" are in the portal scope (§3), but richer resources are Release 2 (§10)                                                                             | A simple protected list in 1B at most (D23)                                                                                |
| C10 | The proposal expects an infrastructure inspection before exact products are chosen. The foundation stack was built first                                              | Keep it portable; complete OPS-02 before choosing hosting                                                                  |

## 5. Decisions needed

Unresolved. No answer may be assumed. The [Gate 0 sheet](gate-0.md) states exactly what is needed, who approves it and the
answer once given.

| ID  | Decision                                                                                                                                                                              | Owner                          | Needed before      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------ |
| D01 | Approve the January channel, interim register, its keepers and reference format                                                                                                       | Membership, Finance, Board     | **1 January 2027** |
| D02 | Tiers, amounts, year and Global validity rules                                                                                                                                        | Membership, Board              | P15                |
| D03 | Term dates, grace, lapse, reactivation and activation conditions                                                                                                                      | Membership, Board              | P13                |
| D04 | Authoritative Master List, Global report format and frequency, anonymised samples                                                                                                     | Membership                     | P12                |
| D05 | Required and optional fields; directory and birthday visibility                                                                                                                       | Membership, privacy lead       | P10                |
| D06 | Chapter ID format, and whether lapsed members and unpaid Global affiliates receive one                                                                                                | IT, Membership                 | P12                |
| D07 | Rules and approvers for part payment, overpayment, exemption and refund                                                                                                               | Finance, President             | P19                |
| D08 | Ratify Finance Director and President joint approval, and stand-ins for absence                                                                                                       | Board                          | P20                |
| D09 | Payment account owner, test access, channels; bank and settlement samples                                                                                                             | Finance, President             | P17                |
| D10 | Does the Board approve memberships, or only see decisions? Built as "only see": [record 13](decisions/0013-application-review.md). Also: may a declined person apply again, and when? | Board                          | P11                |
| D11 | Certificate approvers, attendance threshold, template and credit wording                                                                                                              | Board, Education               | P28                |
| D12 | Who approves events; public visibility; non-member registration; capacity                                                                                                             | Education, Board               | P26                |
| D13 | Zoom licence, session type, permissions and sample reports                                                                                                                            | Education                      | P27                |
| D14 | Who may read minutes, who approves them, and retention                                                                                                                                | Secretary, Board               | P31                |
| D15 | Ratify the role matrix, delegation and who authorises access                                                                                                                          | President, Secretary, Board    | P08                |
| D16 | Named sign-off owners, including a qualified IT reviewer and Board delegate                                                                                                           | Board                          | Gate 0             |
| D17 | Website and hosting access, provider, region, portal address, DNS owner                                                                                                               | IT, Board                      | OPS-02             |
| D18 | Email provider, sending domain and Membership alert mailbox                                                                                                                           | IT, Membership                 | P09                |
| D19 | File storage and malware scanning service                                                                                                                                             | IT                             | P09                |
| D20 | Recovery targets, expected volumes, support hours and incident contacts                                                                                                               | Board, IT                      | P37                |
| D21 | Named privacy lead, notice, purposes, retention and cross-border position                                                                                                             | Board                          | Any real data      |
| D22 | Logo, colours, fonts and photo permissions. Partly answered: [record 8](decisions/0008-brand.md)                                                                                      | Board                          | P04                |
| D23 | Which member resources, if any, belong in 1B                                                                                                                                          | Membership                     | P33                |
| D24 | Reminder timing, wording, consent and contents of the unpaid export                                                                                                                   | Membership, privacy lead       | P16                |
| D25 | Accept the portal reconciliation report in place of bank statement narration                                                                                                          | Finance                        | P21                |
| D26 | Written Board approval of the proposal and this inventory                                                                                                                             | Board                          | Feature work       |
| D27 | Can the Finance Director both propose and approve a match, or is a second Finance person needed?                                                                                      | Finance, President             | P20                |
| D28 | Who may suspend, close or reopen a membership, on what grounds and with what appeal                                                                                                   | Board                          | P13                |
| D29 | Target times for reviewing applications, payment exceptions and certificates                                                                                                          | Membership, Finance, Education | Gate 0             |
| D30 | Who may accept that a payout, payment or bank line does not agree. Built as a draft: Finance explains, the President accepts                                                          | Finance, President             | P21                |
| D31 | What a receipt must say: legal name, address, registration or tax details, and wording                                                                                                | Finance                        | First real receipt |
| D32 | Who approves the January register when the Finance or Membership Director is in it, or added a sheet. Built as a draft: another person in the same role                               | Finance, Membership, Board     | Cutover (P38)      |

## 6. Vendor and account dependencies

| Dependency                                | State                                                  | Fallback                                                    |
| ----------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| Paystack (candidate only)                 | Account, owner and test access unknown                 | Mock gateway for development; current channel for real dues |
| ICF Global data                           | Report format unknown; no direct connection is assumed | Controlled file import                                      |
| Zoom                                      | Licence and permissions unknown                        | CSV import                                                  |
| Bank statements and settlements           | Formats unknown                                        | Manual upload in an agreed format                           |
| Hosting, domain and DNS                   | Owner unknown                                          | Local development only                                      |
| Email, file storage, scanning, monitoring | Not chosen                                             | Local stand-ins; live use refused                           |

The organisation, not the developer or one officer, should own each account (§3 p4).

## 7. Out of scope unless separately approved

- **Release 2 (§10):** richer directory and resources, improved reports, extra integrations, engagement features.
- **Needs separate validation (§12):** commerce, ICW ticketing, editorial publishing, advanced promotional messaging.
- **Not assumed (§3):** a direct ICF Global connection, or a public website redesign.
- **Excluded by the invoice:** extensive legacy data repair, extra gateways, an independent security audit, third-party fees.
- **Playbook items beyond the proposal, held out:** general member announcements (P33), public certificate verification
  (P29), event waitlists (P26). Each needs a change decision.

## 8. January continuity

1. Membership confirms the member list, Global list and approved tiers, and sends instructions from that list.
2. Every renewal gets a unique reference linked to one member or application.
3. Finance keeps one interim register: reference, beneficiary, payer, purpose, amount, part or full, bank evidence,
   approval and receipt number. Unidentified transfers go on a separate list. No unverified confirmation is sent.
4. At cutover the verified register is imported once (MIG-06). Old routes close only when both directors agree.

A useful step outside the portal: ask the website custodian to email the existing join form to the Membership mailbox.

## 9. Intake plan

| Stage                                         | Work                                                                                                             | Exit                               |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Now to 31 December                            | D01 decision; interim register agreed; request samples and account details                                       | January can run without the portal |
| Scope review                                  | Directors review their sections; President and Secretary interviews; settle C2, C3 and C5                        | D26 and D16 recorded               |
| Rules and evidence (P01, P02)                 | Fold this matrix into the register; workflow maps; role matrix; infrastructure assessment                        | Gate 0 signed                      |
| Work that can go ahead after scope acceptance | Two-step verification and access screens to the draft matrix, job monitoring, design system without ICF branding | Tested on synthetic data           |
| Release 1A                                    | Identity and imports, applications, dues, payments, reconciliation, migration                                    | Gate at P25                        |
| Release 1B                                    | Events, attendance, certificates, minutes, handover                                                              | Gate at P40                        |

Dates after 31 December are not proposed because they depend on access, data and stakeholder availability (§10 p11).

## 10. Acceptance of this inventory

| Reviewer                | Section          | Decision | Date |
| ----------------------- | ---------------- | -------- | ---- |
| Membership Director     | MEM, MIG         |          |      |
| Finance Director        | FIN, MIG         |          |      |
| Education process owner | EDU              |          |      |
| President and Secretary | GOV, role matrix |          |      |
| Qualified IT reviewer   | SEC, OPS, UX     |          |      |
| Board or delegate       | Whole inventory  |          |      |
