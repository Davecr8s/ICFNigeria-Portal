# Role and permission matrix

**Status: draft for Gate 0. ICF Nigeria has not ratified it (D15).** It follows proposal §7 and the discovery responses,
and fills gaps with our own cautious proposals, which ICF Nigeria should challenge. The
code grants entry to each area, a person's own records and application, Membership's application review and imports, the Board's application totals, staff access and the audit history. The portal itself
gives the Applicant role, once, to a person who asked to apply and proved their email address. The other permissions below are built with
each feature after approval. Anything not listed is refused.

## Roles

| Role                         | Purpose                                                         | Two-step verification |
| ---------------------------- | --------------------------------------------------------------- | --------------------- |
| Applicant                    | Own application only                                            | Optional              |
| Member                       | Own records and the member directory                            | Optional              |
| Membership Director          | Owns eligibility, identity, tiers and member records            | Required              |
| Membership support           | Prepares routine work                                           | Required              |
| Finance Director             | Owns invoices, ledger, receipts and reconciliation              | Required              |
| Education Director           | Owns events, attendance and certificate preparation             | Required              |
| Education team               | Prepares events and attendance                                  | Required              |
| President                    | Oversight, joint approval of payment exceptions, access changes | Required              |
| Vice President, Board member | Read-only oversight                                             | Required              |
| Secretary                    | Minutes, decisions and handover                                 | Required              |
| Super admin (IT)             | Configuration, security and support, with no business approval  | Required              |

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

| Resource                                 | Action                                                | Who                                     | Condition                                                                                | Reason                |
| ---------------------------------------- | ----------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------- |
| Application                              | Create, view, reply, withdraw                         | Applicant                               | Own                                                                                      | No                    |
| Application                              | View the list and any sent application                | Membership Director, Membership support | Never a draft, never their own                                                           | No                    |
| Application                              | Assign, record document findings, request information | Membership Director, Membership support | Not own; still open                                                                      | Yes, except to assign |
| Application                              | Approve or decline                                    | Membership Director                     | Not own; evidence complete to approve. Board to confirm in writing (D10)                 | Yes                   |
| Application                              | View totals by result                                 | President, Vice President, Board member | No names, references or reasons                                                          | No                    |
| Profile                                  | View, edit ordinary fields                            | Member                                  | Own                                                                                      | No                    |
| Profile                                  | Edit ordinary fields for a member                     | Membership Director, Membership support | At the member's request or for authorised clean-up                                       | Yes                   |
| Credential, Global ID, eligibility, tier | Request a change                                      | Member                                  | Own                                                                                      | Yes                   |
| Credential, Global ID, eligibility, tier | Approve a change                                      | Membership Director                     | Not own; verified evidence                                                               | Yes                   |
| Identity                                 | Link or merge records                                 | Membership Director                     | Reviewed evidence, never name or email alone                                             | Yes                   |
| Chapter status                           | Suspend, lift or close                                | Not decided (D28)                       |                                                                                          | Yes                   |
| Global report, Master List               | Upload, match columns, view the check, cancel         | Membership Director, Membership support | Holding area only                                                                        | To cancel             |
| Global report, Master List               | Leave a row out                                       | Membership Director, Membership support | Before approval                                                                          | Yes                   |
| Global report, Master List               | Say who a row is, or that it is a new person          | Membership Director                     | Reviewed evidence, never name or email alone                                             | Yes                   |
| Global report, Master List               | Approve import                                        | Membership Director                     | Never a file they uploaded; own record left out; no unresolved row included. Draft (D15) | Yes                   |
| Global report, Master List               | Download the log                                      | Membership Director                     | No names or emails                                                                       | Yes                   |
| Member list                              | Export                                                | Membership Director                     | Needed fields only                                                                       | Yes                   |
| Directory                                | Search                                                | Member                                  | Active; approved fields and contact choices only (D05)                                   | No                    |

### Fees, payments and reconciliation

| Resource                            | Action                  | Who                                                 | Condition                                 | Reason               |
| ----------------------------------- | ----------------------- | --------------------------------------------------- | ----------------------------------------- | -------------------- |
| Fee schedule                        | Draft                   | Finance Director, Membership Director               |                                           | No                   |
| Fee schedule                        | Approve                 | Board or its delegate (D02)                         | Not the drafter                           | Yes                  |
| Invoice                             | View, pay               | Member, Applicant                                   | Own                                       | No                   |
| Invoice                             | Void and reissue        | Finance Director                                    | No allocated payment                      | Yes                  |
| Payment, receipt                    | View                    | Member                                              | Beneficiary                               | No                   |
| Payment status, balance             | View                    | Membership Director, Membership support             | Status and balance only, not bank details | No                   |
| Ledger, bank and settlement records | View, import, reconcile | Finance Director                                    |                                           | Yes, for differences |
| Unmatched transfer                  | Propose a match         | Finance Director or a named Finance assistant (D27) | Evidence attached                         | Yes                  |
| Unmatched transfer                  | Approve a match         | Finance Director **and** President                  | Two people; same evidence version (D08)   | Yes                  |
| Refund, reversal, exemption         | Request                 | Finance Director                                    | Linked to the original entry              | Yes                  |
| Refund, reversal, exemption         | Approve                 | Not decided (D07)                                   | Not the requester                         | Yes                  |
| Finance reports                     | Export                  | Finance Director                                    |                                           | Yes                  |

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

| File                                   | Add                                     | Staff who may open it                            |
| -------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| Credential, application or ID evidence | Applicant, Member                       | Membership Director, Membership support          |
| Headshot                               | Applicant, Member                       | Membership Director, Membership support          |
| Minutes                                | Secretary                               | Secretary, President. Wider access waits for D14 |
| Bank statement                         | Finance Director                        | Finance Director                                 |
| Evidence for matching a transfer       | Finance Director                        | Finance Director, President                      |
| File to import                         | Membership Director, Membership support | Membership Director                              |
| Receipt                                | Nobody. The portal itself               | Finance Director                                 |
| Certificate                            | Nobody. The portal itself               | Education Director, Education team               |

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
