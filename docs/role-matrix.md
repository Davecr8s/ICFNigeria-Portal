# Role and permission matrix

**Status: draft for Gate 0. ICF Nigeria has not ratified it (D15).** It follows proposal §7 and the discovery responses,
and fills gaps with our own cautious proposals, which ICF Nigeria should challenge. The
code grants entry to each area, a person's own records and application, Membership's application review and imports, the Board's application totals, member records and their protected changes, fee schedules, invoices, renewals, staff access and the audit history. The portal itself
gives the Applicant role, once, to a person who asked to apply and proved their email address. The other permissions below are built with
each feature after approval. Anything not listed is refused.

## Roles

| Role                         | Purpose                                                          | Two-step verification |
| ---------------------------- | ---------------------------------------------------------------- | --------------------- |
| Applicant                    | Own application only                                             | Optional              |
| Member                       | Own records and the member directory                             | Optional              |
| Membership Director          | Owns eligibility, identity, tiers and member records             | Required              |
| Membership support           | Prepares routine work                                            | Required              |
| Finance Director             | Owns invoices, ledger, receipts and reconciliation               | Required              |
| Finance support              | Prepares bank transfers and evidence. Proposed in P20 (D15, D27) | Required              |
| Education Director           | Owns events, attendance and certificate preparation              | Required              |
| Education team               | Prepares events and attendance                                   | Required              |
| President                    | Oversight, joint approval of payment exceptions, access changes  | Required              |
| Vice President, Board member | Read-only oversight                                              | Required              |
| Secretary                    | Minutes, decisions and handover                                  | Required              |
| Super admin (IT)             | Configuration, security and support, with no business approval   | Required              |

A person may hold more than one role, such as member and Finance Director. Roles never cancel the rules below.

## Rules that always apply

1. **Own record:** nobody approves their own application, tier, exemption, refund, certificate exception or access.
2. **Two approvals means two people**, even if one person holds both roles.
3. **Changed evidence restarts approval.** An approval applies only to the version that was reviewed.
4. **Reasons are compulsory** where marked, and are kept with the person and time.
5. **Every export is recorded** with its filter and row count.

## Permissions

"Reason" means the action is refused without one.

### Applications, members and directory

| Resource                                 | Action                                                                               | Who                                             | Condition                                                                                                                                     | Reason                |
| ---------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Application                              | Create, view, reply, withdraw                                                        | Applicant                                       | Own                                                                                                                                           | No                    |
| Application                              | View the list and any sent application                                               | Membership Director, Membership support         | Never a draft, never their own                                                                                                                | No                    |
| Application                              | Assign, record document findings, request information                                | Membership Director, Membership support         | Not own; still open                                                                                                                           | Yes, except to assign |
| Application                              | Approve or decline                                                                   | Membership Director                             | Not own; evidence complete to approve. Board to confirm in writing (D10)                                                                      | Yes                   |
| Application                              | View totals by result                                                                | President, Vice President, Board member         | No names, references or reasons                                                                                                               | No                    |
| Profile                                  | View, edit ordinary fields                                                           | Member                                          | Own                                                                                                                                           | No                    |
| Name                                     | Request a correction                                                                 | Member; Membership Director, Membership support | Own, with a document; staff never for their own record                                                                                        | Yes                   |
| Name                                     | Approve a correction                                                                 | Membership Director                             | Not own, not the person who asked                                                                                                             | Yes                   |
| Profile                                  | Edit ordinary fields for a member                                                    | Membership Director, Membership support         | Not built. At the member's request or for authorised clean-up                                                                                 | Yes                   |
| Member record                            | View the list and any record                                                         | Membership Director, Membership support         | Status and billing status, no amounts                                                                                                         | No                    |
| Credential, Global ID                    | Request a change                                                                     | Member; Membership Director, Membership support | Own, with a document; staff never for their own record. Eligibility and tier wait for D02                                                     | Yes                   |
| Credential, Global ID, eligibility, tier | Approve a change                                                                     | Membership Director                             | Not own, not the person who asked; verified evidence                                                                                          | Yes                   |
| Identity                                 | Ask to join records, offer a record to an account, or move an account to a new email | Membership Director, Membership support         | Not own                                                                                                                                       | Yes                   |
| Identity                                 | Approve the same                                                                     | Membership Director                             | Not own, not the person who asked; reviewed evidence, never name or email alone. Never a staff or Board account. Draft (D15)                  | Yes                   |
| Identity                                 | Invite a member to their record                                                      | Membership Director                             | The address has no account yet; the member confirms the record                                                                                | Yes                   |
| Chapter status                           | Ask to suspend, lift or close                                                        | Membership Director                             | Not own. Draft (D28), closed outside development and test                                                                                     | Yes                   |
| Chapter status                           | Approve the same                                                                     | President                                       | Not own; sees the request and its evidence only. Draft (D28)                                                                                  | Yes                   |
| Global report, Master List               | Upload, match columns, view the check, cancel                                        | Membership Director, Membership support         | Holding area only                                                                                                                             | To cancel             |
| Global report, Master List               | Leave a row out                                                                      | Membership Director, Membership support         | Before approval                                                                                                                               | Yes                   |
| Global report, Master List               | Say who a row is, or that it is a new person                                         | Membership Director                             | Reviewed evidence, never name or email alone                                                                                                  | Yes                   |
| Global report, Master List               | Approve import                                                                       | Membership Director                             | Never a file they uploaded; own record left out; no unresolved row included. Draft (D15)                                                      | Yes                   |
| Global report, Master List               | Download the log                                                                     | Membership Director                             | No names or emails                                                                                                                            | Yes                   |
| Member list                              | Export                                                                               | Membership Director                             | Needed fields only                                                                                                                            | Yes                   |
| Directory                                | Search                                                                               | Member                                          | Active, inside a term; only people who chose to appear, approved fields and contact choices. Draft (D05), closed outside development and test | No                    |
| Privacy request                          | Send, follow, withdraw                                                               | Anyone who can sign in                          | Own                                                                                                                                           | No                    |
| Privacy request                          | View, give to someone in Membership                                                  | Membership Director, Membership support         | Not own. Draft (D15, D21)                                                                                                                     | No                    |
| Privacy request                          | Answer                                                                               | Membership Director                             | Not own; given to someone first. Draft (D15, D21)                                                                                             | Yes                   |

### What a member can open, by Chapter status

Draft until D03 and D28 are answered. Read on every request.

| Chapter status                                | Own record, ask for a correction | Past receipts | Invoices, billing status | Directory, events, certificates |
| --------------------------------------------- | -------------------------------- | ------------- | ------------------------ | ------------------------------- |
| Active, inside a term                         | Yes                              | Yes           | Yes                      | Yes                             |
| Pending, lapsed, or Active with no term today | Yes                              | Yes           | Yes                      | No                              |
| Suspended or closed                           | Yes                              | Yes           | No                       | No                              |

### Fees, payments and reconciliation

| Resource                                                        | Action                                                | Who                                              | Condition                                                                                                                                                | Reason               |
| --------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Fee schedule                                                    | View                                                  | Finance Director, Membership Director, President |                                                                                                                                                          | No                   |
| Fee schedule                                                    | Draft, send, withdraw                                 | Finance Director, Membership Director            | Only while it is a draft; only the sender withdraws                                                                                                      | Yes, to send         |
| Fee schedule                                                    | Approve, return, stop                                 | President, as the Board's delegate               | Nobody who prepared it. Draft (D02)                                                                                                                      | Yes                  |
| Invoice                                                         | View                                                  | Member, Applicant                                | Own, with receipt numbers                                                                                                                                | No                   |
| Invoice                                                         | View, preview, issue                                  | Finance Director                                 | Not own; from approved fees only. Draft (D03), closed outside development and test                                                                       | No                   |
| Invoice                                                         | Void and reissue                                      | Finance Director                                 | Not own; no money or online payment attempt on it                                                                                                        | Yes                  |
| Own online payment                                              | Start, follow                                         | Member, applicant with an invoice                | Own issued invoice; the whole balance, or the next part once instalments are approved; may name another payer. Closed outside development and test (D09) | No                   |
| Online payments and payment notices                             | View                                                  | Finance Director                                 | Read only: nobody confirms one by hand. No checkout address                                                                                              | No                   |
| Online payments and payment notices                             | Check again                                           | Finance Director                                 | Only asks the provider again. Not for an amount that does not agree                                                                                      | Yes                  |
| Own renewal                                                     | See, confirm dues                                     | Member                                           | Active or lapsed only; an approved, open year. Draft (D03), closed outside development and test                                                          | No                   |
| Renewal invoices for a group                                    | Issue                                                 | Finance Director                                 | Only people they tick; not own                                                                                                                           | No                   |
| Renewal list                                                    | View                                                  | Membership Director, Membership support          | Statuses only                                                                                                                                            | No                   |
| Renewal dates                                                   | Draft, send, withdraw                                 | Membership Director                              | From approved fees; only the sender withdraws                                                                                                            | Yes, to send         |
| Renewal dates                                                   | Approve, return, stop                                 | President                                        | Nobody who prepared them. Draft (D03, D24)                                                                                                               | Yes                  |
| Unpaid members and affiliates                                   | Export                                                | Membership Director                              | Name, contact and statuses; no amounts. Draft (D24)                                                                                                      | Yes                  |
| Exemption of renewal dues                                       | Request, withdraw                                     | Finance Director                                 | Whole balance; not own                                                                                                                                   | Yes                  |
| Exemption of renewal dues                                       | Approve, refuse                                       | President                                        | Not the requester or who benefits. Draft (D07)                                                                                                           | Yes                  |
| Payment, receipt                                                | View                                                  | Member                                           | Beneficiary                                                                                                                                              | No                   |
| Payment status, balance                                         | View                                                  | Membership Director, Membership support          | Status only for now, with the next dues invoice and what activation still needs. No bank details                                                         | No                   |
| Membership                                                      | Activate                                              | Nobody. The portal itself                        | Approved application, clear evidence and dues paid in full. Draft (D03)                                                                                  | No                   |
| Ledger, bank and settlement records                             | View, import, reconcile                               | Finance Director                                 |                                                                                                                                                          | Yes, for differences |
| Bank statement lines, transfers, evidence                       | View                                                  | Finance Director, Finance support                | Every line of incoming money. The President sees only proposals                                                                                          | No                   |
| Bank statement                                                  | Add, throw a file away                                | Finance Director, Finance support                | Balances must agree; closed outside development and test                                                                                                 | No                   |
| Transfer evidence                                               | Add, replace                                          | Finance support                                  | Own number; the earlier version stays                                                                                                                    | No                   |
| Bank transfer                                                   | Propose or withdraw a match                           | Finance support                                  | Evidence attached; not own invoice; not if given to somebody else. Draft (D27), closed outside development and test                                      | Yes, to propose      |
| Bank transfer                                                   | Give to somebody in Finance support, mark as a payout | Finance Director                                 | Not once recorded                                                                                                                                        | Yes                  |
| Bank transfer                                                   | Approve a match, send back                            | Finance Director **and** President               | Two people, neither the proposer nor a beneficiary; same version and evidence. Draft (D08)                                                               | Yes                  |
| Own payment history                                             | View                                                  | Member, Applicant                                | Own. Not when suspended or closed. No staff names or reasons                                                                                             | No                   |
| Member accounts, recorded payments, corrections, money to check | View                                                  | Finance Director                                 | Read only                                                                                                                                                | No                   |
| Instalments, refund, chargeback, reversal, closing a question   | Request, withdraw                                     | Finance Director                                 | Linked to the original; evidence needed; not own. Draft (D07), closed outside development and test                                                       | Yes                  |
| Instalments, refund, chargeback, reversal, closing a question   | Approve, refuse                                       | President                                        | Not the requester or who it is about. Draft (D07)                                                                                                        | Yes                  |
| Confirmed money that the invoice does not need                  | Record as received                                    | Finance Director                                 | Not own. It becomes credit, never moves to another invoice. Draft (D07)                                                                                  | Yes                  |
| Approved refund                                                 | Record as made, or stop                               | Finance Director                                 | Only after it was made outside the portal, with its reference; not own                                                                                   | Yes                  |
| Membership review after money went back                         | View                                                  | Membership Director, Membership support          | No amounts                                                                                                                                               | No                   |
| Membership review after money went back                         | Close                                                 | Membership Director                              | Not own. Changes no status. Draft (D07, D28)                                                                                                             | Yes                  |
| Other exemption                                                 | Request, approve                                      | Not decided (D07)                                |                                                                                                                                                          | Yes                  |
| Finance reports                                                 | Export                                                | Finance Director                                 |                                                                                                                                                          | Yes                  |

### Events and certificates

| Resource          | Action                     | Who                                                                                  | Condition                             | Reason              |
| ----------------- | -------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------- | ------------------- |
| Event             | Draft, edit                | Education Director, Education team                                                   | Not yet published                     | No                  |
| Event             | Approve to publish, cancel | Not decided (D12)                                                                    | Not the drafter                       | Yes, to cancel      |
| Registration      | Create, cancel, view       | Member                                                                               | Own; approved event rules             | No                  |
| Attendance        | Import, match, resolve     | Education Director, Education team                                                   |                                       | Yes, for exceptions |
| Certificate list  | Submit                     | Education Director                                                                   | No unresolved row                     | No                  |
| Certificate list  | Approve release            | Named approver: President, Vice President or Membership Director were proposed (D11) | Not the submitter; not including self | Yes, to return      |
| Certificate       | View, download             | Member                                                                               | Own                                   | No                  |
| Certificate       | Correct or withdraw        | Education Director requests; named approver approves (D11)                           | Linked to the original                | Yes                 |
| Education reports | Export                     | Education Director                                                                   |                                       | Yes                 |

### Oversight, records and access

| Resource                          | Action                                              | Who                                                    | Condition                                                                                 | Reason           |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------------- |
| Board totals                      | View                                                | President, Vice President, Board member                | Totals only, no personal records                                                          | No               |
| Minutes                           | Draft, edit, submit                                 | Secretary                                              | Draft only; changes create a version                                                      | No               |
| Minutes                           | Approve                                             | Not decided (D14)                                      | Not the drafter                                                                           | Yes, to return   |
| Minutes                           | View                                                | Secretary, President; wider audience not decided (D14) | Every view recorded                                                                       | No               |
| Decision register                 | View                                                | Secretary, President, Board (D14)                      | No private evidence                                                                       | No               |
| Role                              | Request a grant or removal                          | Secretary, President                                   | Start date, role and person named                                                         | Yes              |
| Role                              | Authorise                                           | President **and** Secretary                            | Two people; not own access                                                                | Yes              |
| Role                              | Authorise for, or reset, the President or Secretary | Super admin (IT), asked by an officer                  | Two people; not own access. Set by the product lead; to ratify (D15)                      | Yes              |
| Role                              | Emergency removal                                   | President or Secretary                                 | Reviewed afterwards by the other, or by the super admin when an officer was removed (D15) | Yes              |
| Settings, monitoring, failed jobs | View, maintain                                      | Super admin (IT)                                       | No business approval                                                                      | Yes, for changes |
| Personal records                  | Support access                                      | Super admin (IT)                                       | Approved, time-limited and recorded (D15)                                                 | Yes              |
| Audit history                     | View                                                | President; IT for technical events (D15)               | Every view recorded; nobody edits                                                         | Yes              |

### Private files

Built in P09, with import files added in P12. Every opening is recorded. A person's own files also open for that person. Draft, like the rest of this page (D15).

| File                                   | Add                                                        | Staff who may open it                                                                                     |
| -------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Credential, application or ID evidence | Applicant, Member, Membership Director, Membership support | Membership Director, Membership support. President, for a request to suspend, lift or close               |
| Headshot                               | Applicant, Member                                          | Membership Director, Membership support                                                                   |
| Minutes                                | Secretary                                                  | Secretary, President. Wider access waits for D14                                                          |
| Bank statement                         | Finance Director, Finance support                          | Finance Director, Finance support                                                                         |
| Financial evidence                     | Finance Director, Finance support                          | Finance Director. Finance support, for a transfer. President, once it supports a proposal or a correction |
| File to import                         | Membership Director, Membership support                    | Membership Director                                                                                       |
| Receipt                                | Nobody. The portal itself                                  | Finance Director                                                                                          |
| Certificate                            | Nobody. The portal itself                                  | Education Director, Education team                                                                        |

The super admin cannot open any of them.

## Ownership boundaries and delegation

| Area                    | Accountable owner   | May delegate                  | Must not delegate                                                          |
| ----------------------- | ------------------- | ----------------------------- | -------------------------------------------------------------------------- |
| Members and identity    | Membership Director | Data entry, follow-up         | Eligibility, tier, merge, import approval                                  |
| Money                   | Finance Director    | Recording, evidence gathering | Either approval of an unmatched transfer, except to a Board-named stand-in |
| Events and certificates | Education Director  | Drafting, matching            | Submitting the list; release approval                                      |
| Minutes and handover    | Secretary           | Typing drafts                 | Submission, access authorisation                                           |
| Technical operation     | Super admin (IT)    | Agreed support tasks          | Emergency access without a record                                          |

A delegation names both people, the exact action, start and end dates, and who approved it. It ends by itself, cannot be
passed on, and does not let one person give both approvals.

**Sign-off of the portal itself** is separate from daily approvals. Membership accepts identity, membership and renewals;
Finance accepts the ledger and reconciliation; Education accepts events and certificates together with its confirmed
approvers; a qualified IT reviewer accepts security; the Board or its delegate gives final acceptance (D16).

## Points for ICF Nigeria to notice

- **One-person Finance team:** if the Finance Director both proposes and approves a match, only the President's check is
  independent. D27 asks whether that is acceptable.
- **Board and membership approvals:** one response lists these as a Board decision, but the proposal gives them to the
  Membership Director. The portal follows the proposal until the Board confirms in writing (D10).
- **Finance access:** Finance named only itself. Membership still needs payment status to do its work, so this draft shares
  status and balance but not bank details.
