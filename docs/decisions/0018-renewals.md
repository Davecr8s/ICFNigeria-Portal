# 18. Renewals, reminders and lapsing

Status: accepted for invented data. Every date, condition and approver waits for D03, D07 and D24. January waits for D01
Date: 25 December 2026
Type: policy and architecture
Answers: MEM-10, MEM-11, MEM-12, the P16 part of MEM-17 and MIG-05. Builds on decisions 9, 11, 15 and 17
Changes: decision 17 said that only the Finance Director issues invoices. A member now issues their own renewal invoice by confirming the dues
Decided by: product lead on 25 December 2026, by approving the P16 plan. D01, D03, D07 and D24 still belong to ICF Nigeria

**Decision, the dates (draft until D03 and D24):** for each membership year the Membership Director enters the first day, the last day to pay and
the reminder days, and names one approved fee version. The President approves. Nobody approves dates they helped to prepare. Approved dates never
change: a new version replaces them, or the President stops them. The portal suggests no date.

**Decision, the journey:** Review details, Confirm dues, Pay, Receipt and status.

- Confirming issues the invoice. Pressing again, or a retry, returns the same one. A person has one dues invoice for each year.
- The Finance Director may issue for people they tick, for example when a company pays. The portal never issues an invoice by itself and never
  takes money automatically.
- Anyone whose ICF Global evidence is claimed, unclear, missing or out of date is on hold: no invoice, no reminder and no lapse.
- Online payment (P17, P18) and receipts (P21) do not exist yet, and the pages say so.

**Decision, renewing (draft until D03 and D07):** the portal adds the new period once, when verified payments and an approved exemption together
cover the whole invoice. A lapsed member becomes active again. The Chapter ID never changes. If newer evidence leads to another tier, a person
must look first.

**Decision, lapsing (draft until D03):** the portal lapses only an active member who has no period today and whose issued invoice is wholly unpaid
after the last day to pay. Someone part paid, on hold, never invoiced or with a payment on its way is left to a person.

**Decision, exemptions (draft until D07):** the Finance Director asks and the President approves, for the whole remaining balance of renewal dues.
Neither may be the person who benefits. If money arrived since, they ask again. An exemption still does not count for a first activation.

**Decision, reminders (draft until D24):** one email for each approved day, about dues only, without amounts. The database cancels waiting
reminders in the transaction that settles the dues, and the worker checks the balance again just before sending. A reminder already handed to
the email provider cannot be called back.

**Decision, the unpaid list (draft until D24):** the Membership Director downloads unpaid members, or unpaid ICF Global affiliates, for one
year. It holds name, email, phone, Chapter status, ICF Global status and paid status, never amounts. It needs a reason and is recorded. The portal
never reads or changes a WhatsApp group.

`RENEWALS_MODE` is closed by default and needs `INVOICES_MODE`. **Staging and production refuse to start with it open** until these rules are
approved.

**Why:** one database view, `renewal_status`, says where each member stands. Lists, reminders, lapsing and the database's own checks all read it,
so they cannot disagree. Members confirm their own dues so that nobody is billed without knowing, and staff do not issue each invoice by hand.

**Consequences:**

- January 2027 runs on the interim register, not here. See the [runbook](../runbooks/interim-renewals.md).
- A fixed due date that has passed stops new confirmations. ICF Nigeria must then approve a new fee version.
- Someone who never confirms never lapses by themselves. They stay on the "Unpaid after grace" list for a person to decide.
- An exemption cannot be undone in the portal, and part of a balance cannot be excused.
- People without an account get no reminder. They are on the unpaid list.
- To go back to P15, set `RENEWALS_MODE=closed` and redeploy the previous build. The new tables can stay. The database then still refuses to lapse
  or restore someone without proof.
