# Workflow maps

**Status: draft for Gate 0. No ICF Nigeria owner has signed these.** They follow the technical proposal. A label such as
"rule D03" marks a rule that ICF Nigeria has not decided; see the [Gate 0 sheet](gate-0.md). Nothing undecided is built.

In every flow, each decision records the person, time and reason, and the system refuses steps taken out of order.

## 1. New applicant to active member

Owner: Membership Director. Requirements MEM-01 to MEM-05, FIN-02, FIN-05, FIN-10. Proposal §4A.

```mermaid
flowchart TD
  A[Applicant verifies email and applies] --> B[Portal gives a reference and alerts Membership]
  B --> C{Membership Director reviews evidence}
  C -->|More information needed| D[Applicant replies]
  D --> C
  C -->|Declined, with reason| X[Applicant is told. No invoice]
  C -->|Approved| E{Approved fee rule exists? D02}
  E -->|No| H[Held. Membership is alerted]
  E -->|Yes| F[Finance Director checks a preview and issues the invoice]
  F --> G[Applicant or payer pays on the approved route]
  G --> I{Server confirms payment with the provider}
  I -->|Failed, pending or mismatched| J[No activation. Exception shown to Finance]
  I -->|Verified and allocated| K{Activation conditions met? D03}
  K -->|Not yet, such as a part payment| L[Stays pending. Balance shown]
  L --> G
  K -->|Yes| M[Membership active. Needs a Chapter ID, D06]
  M --> N[Receipt, welcome email and member access]
```

- Membership support may prepare a case but cannot approve it.
- Approval, an issued invoice or a browser "success" page never activates membership.
- A verified part payment still gets a receipt, even though activation waits.
- Fees go from draft to the President's approval, then into force. An issued invoice never changes; it is voided and replaced. Built in P15 as
  a draft. See [decision 17](decisions/0017-fees-invoices-and-activation.md).

## 2. Existing member to renewal

Owner: Membership Director. Requirements MEM-05 to MEM-12, FIN-01, MIG-03. Proposal §4B.

```mermaid
flowchart TD
  A[Approved Master List and payment history] --> B[Dry run in a holding area]
  B --> C{Clearly known or clearly new?}
  C -->|No| D[Membership review queue]
  D --> C
  C -->|Yes| E[Import approved. Permanent Chapter ID kept. New IDs wait for D06]
  G[Dated ICF Global report] --> H[Holding area. Local records are not changed]
  H --> I{Matches and agrees with the local record?}
  E --> I
  I -->|No or unknown| J[Membership reviews the evidence]
  J --> K
  I -->|Yes| K[Global status recorded with report date]
  K --> L[Tier proposed from approved rules, D02]
  L --> M[Member confirms dues, or Finance issues. One invoice for the approved term, D03]
  M --> N[Reminders, rule D24]
  N --> O{Verified payment or approved exemption?}
  O -->|No, before the deadline| N
  O -->|Part paid or on hold| R[A person decides]
  O -->|Nothing paid after the deadline| P[Lapsed under rule D03. ID and history kept]
  O -->|Yes| Q[Term renewed and reminders stopped]
```

- Names and emails suggest a match; they never decide one.
- Members without a Global ID stay in the same record if they gain one later.
- The last part, from the dates to renewing, reminders and lapsing, was built in P16 as a draft and is closed outside development and test. See
  [decision 18](decisions/0018-renewals.md). January 2027 uses the [interim runbook](runbooks/interim-renewals.md).

## 3. Payment to settlement

Owner: Finance Director. Requirements FIN-04 to FIN-13. Proposal §5.

```mermaid
flowchart TD
  A[Payment arrives] --> B{Which route?}
  B -->|Gateway| C{Signed notice and server check agree on reference, amount and currency?}
  C -->|No| T[Held and checked with the provider. Nothing posted]
  T --> C
  C -->|Yes| D{Already posted?}
  D -->|Yes| R[Ignored and recorded]
  D -->|No| E[Allocated once to the invoice]
  B -->|Bank transfer| S{Finance sees it on the bank record?}
  S -->|Not yet| U[Waits. Nothing posted]
  U --> S
  S -->|Yes| Q[Unallocated list. Nothing posted]
  Q --> G[Finance support gathers evidence and proposes a match]
  G --> H{Finance Director and President both approve? D08 and D27}
  H -->|No| Q
  H -->|Yes| E
  E --> I[Balance updated. Rules for part and overpayment, D07]
  I --> J[Receipt issued]
  I --> K[Imported settlement and bank statement compared]
  K --> L{Gross, deductions, net, date and reference agree?}
  L -->|No| M[Difference investigated by Finance]
  M --> K
  L -->|Yes| N[Marked settled]
```

- Built in P17 and P18: online payments and signed notices, with a practice provider only. See
  [decision 19](decisions/0019-online-payment-attempts.md) and [decision 20](decisions/0020-payment-notices-and-posting.md).
- Built in P19, as a draft until D07: instalments, extra money, refunds, chargebacks and reversals. Finance asks, the President approves, and a refund is
  made outside the portal before Finance records it. See [decision 21](decisions/0021-part-payments-and-corrections.md).
- Built in P20, as a draft until D08 and D27: bank statements, evidence and joint approval of every transfer, also of one that looks clear. See
  [decision 22](decisions/0022-bank-transfers.md).
- Built in P21, as a draft until D30: receipts, payout reports, matching with the bank, differences and reports. Finance explains what cannot be
  put right and the President accepts it. See [decision 23](decisions/0023-receipts-and-reconciliation.md).
- A receipt confirms a verified payment. "Settled" separately confirms the money reached the bank.
- Joint approval settles only who a transfer is for. It cannot override a failed gateway payment or replace the bank check.
- Refunds, chargebacks and reversals are new entries linked to the original, approved under rule D07. Nothing is edited or
  deleted. Any effect on membership goes to Membership.

## 4. Event to certificate

Owner: Education Director. Requirements EDU-01 to EDU-11. Proposal §6.

```mermaid
flowchart TD
  A[Education drafts event and attendance rule] --> B{Membership Director approves?}
  B -->|No| A
  B -->|Yes| C[Event shown to the approved audience]
  C --> D[Member or approved non-member registers once]
  D --> E[Confirmation and joining details sent]
  E --> F[Session held on Zoom]
  F --> G[Attendance imported by CSV or approved integration]
  G --> H{Matched to one registration?}
  H -->|No| I[Education resolves it, with a reason]
  I --> H
  H -->|Yes| J[Repeat joins combined without double counting]
  J --> K{Meets the attendance rule? D11}
  K -->|No| L[Not eligible. Reason shown to Education]
  L -->|Exception requested| M
  K -->|Yes| M[Education submits the reviewed list]
  M --> N{Named approver approves? D11}
  N -->|Returned| I
  N -->|Approved| O[Certificate issued once with unique ID]
  O --> P[Private link and member history]
  P -->|Error found| Q[Approved correction or withdrawal, linked to the original]
```

- Built in P26, closed outside development and test until D12 is confirmed in writing: everything up to "Confirmation and joining details sent". See
  [decision 28](decisions/0028-events.md).
- While the Membership Director is away, another director or the super admin may stand in with a reason. Nobody decides about an event they helped to prepare.
- A change after publishing waits hidden for its own approval. A new time, new joining details or a cancellation goes to everyone with a place.
- Joining details are on a private page, never in an email.
- Built in P27, closed outside development and test until D13 and D21: attendance from a file. A connection to Zoom exists only as a practice version. See [decision 29](decisions/0029-zoom-and-attendance.md).
- Built in P28, closed outside development and test until D11: from "Matched to one registration?" to "Named approver approves?". See [decision 30](decisions/0030-who-qualifies.md).
- Built in P29, closed outside development and test until D11 and D22: from "Certificate issued once" to the end. The approval of the list issues the certificates, with a design that was approved before. See [decision 31](decisions/0031-certificates.md).
- Built in P30: reports, a list of what needs attention, two files and the Board's totals. An event with an open row says "not known yet", never zero. See [decision 32](decisions/0032-education-reports.md).
- Only an exact registration number or email address matches by itself. While a row waits for an answer, nobody is called absent.
- A failure of Zoom never takes away a place. It stands in a list until someone tries again.
- Registration alone never makes someone eligible.
- Credit wording appears only if the Education Director enters it with its authority and a proof, and the approver of the list has seen it. The portal never awards it.

## 5. Leadership transition

Owners: President and Secretary. Requirements GOV-05, GOV-06. Proposal §7.

```mermaid
flowchart TD
  A[Leadership change confirmed by the Board] --> B[One of the three offices asks, with day, reason and minute]
  B --> C{Another of them agrees? D15}
  C -->|No| B
  C -->|Yes| D[New officer gets a link to their own account]
  C -->|Yes| F{First day reached?}
  F -->|Yes| H[In one step: old role, sessions and links end, new role starts, open cases move]
  D --> E[Own password and two-step verification]
  H --> I[Role works once two-step verification is on]
  E --> I
  H --> J[The old access is refused. History keeps every name]
```

- The three offices are President, Membership Director and Secretary. Nobody takes part in their own handover. If only one is free, the super admin is the second person. To be ratified (D15).
- Built in P32, closed outside development and test until D15. See [decision 35](decisions/0035-leadership-handover.md) and the [runbook](runbooks/staff-access.md).
- Passwords are never handed over. The old role ends on its day, also when the successor is not ready.
- A case about the new person stays behind and is listed.
- A recovery fills an office when nobody is left who can. It has its own switch until the Board approves the procedure.
- Built in P31, closed outside development and test until D14 and D21: minutes and decisions belong to the office, so a new Secretary sees every version, and the names of those before stay on them. See [decision 33](decisions/0033-minutes-and-decisions.md).

## Three separate statuses

Each person has three independent statuses. Changing one never silently changes another.

|                   | ICF Global status                             | Chapter status                             | Billing status                                       |
| ----------------- | --------------------------------------------- | ------------------------------------------ | ---------------------------------------------------- |
| Question answered | Is the ICF Global affiliation confirmed?      | Is this person a member of the chapter?    | What is owed for this term?                          |
| Source of truth   | Dated Global report, reviewed by Membership   | Membership decision plus activation rules  | Invoices and verified allocations                    |
| Changed by        | Import and Membership review                  | Defined transitions below                  | Calculated, never typed in                           |
| Values            | Not claimed, Claimed, Valid, Expired, Unclear | Pending, Active, Lapsed, Suspended, Closed | Not invoiced, Due, Part paid, Paid, Overpaid, Exempt |
| Still to confirm  | How often it is refreshed (D04)               | Transition rules (D03, D28)                | Part payment, overpayment and exemption (D07)        |

Examples: a valid Global member who has not paid is _Valid, Pending, Due_. A long-standing member without a Global ID can be
_Not claimed, Active, Paid_. A member whose Global membership ends mid-term becomes _Expired, Active, Paid_, and Membership
is alerted; whether anything else follows is rule D02.

### Protected changes

```mermaid
flowchart LR
  A[Member or Membership asks, with a reason] --> B{Anything that contradicts it?}
  B -->|Yes| C[Held, with the reasons shown]
  B -->|No| D{A second person decides}
  C -->|Cleared up| D
  C -->|Turned down or withdrawn| F[Record unchanged]
  D -->|Approve| E[Old value ends and stays in the history]
  D -->|Do not approve| F
```

This covers the ICF Global ID, credential, name, joining a duplicate, offering a record to an account, a lost email and Chapter status. See
[decision 15](decisions/0015-identity-and-status.md).

### Privacy requests

```mermaid
flowchart LR
  A[Anyone signed in asks] --> B[Membership is told]
  B --> C[Given to someone in Membership]
  C --> D{Membership Director answers}
  D --> E[Done, with the answer]
  D --> F[Not done, with the reason]
  A -->|Changes their mind| G[Withdrawn]
```

A draft until D15 and D21. The portal deletes and changes nothing by itself. See [decision 16](decisions/0016-profile-and-directory.md).

### Chapter status transitions

```mermaid
stateDiagram-v2
  [*] --> Pending: application received
  Pending --> Active: approved, conditions met
  Pending --> Closed: declined or withdrawn
  Active --> Lapsed: term ended unpaid, rule D03
  Lapsed --> Active: renewed, rule D03
  Active --> Suspended: authorised decision, rule D28
  Suspended --> Active: suspension lifted
  Active --> Closed: resigned or removed, rule D28
  Lapsed --> Closed: rule D03
  Suspended --> Closed: rule D28
```

Suspending, lifting a suspension and closing need a request by the Membership Director and the President's approval. This is a draft, and is closed
outside development and test until D28. A person can never set Active from Pending or Lapsed by hand. A joined duplicate goes from Pending to
Closed.

The Chapter ID survives every transition. Any transition not shown is refused. Reopening a closed membership is not defined
(D28). Imported members enter as Pending (decision 14). Their approved status is set during the authorised migration.
