# 15. Member identity, protected changes and Chapter status

Status: accepted for invented data. Approver roles wait for D15, access by status for D03, and suspension and closure for D28
Date: 24 December 2026
Type: policy and architecture
Answers: MEM-05, MEM-06, MEM-08, MEM-09, MEM-14 and the invitation part of MIG-04. Builds on decisions 9 to 14
Decided by: product lead on 24 December 2026, by approving the P13 plan. D02, D03, D06, D15 and D28 still belong to ICF Nigeria

**Decision, who decides (draft):** nothing protected changes until a second person approves, with a reason and a recent password and code.
Nobody approves a request they made or one about their own record. The database refuses both as well.

| Change                                          | Prepared by                   | Approved by         |
| ----------------------------------------------- | ----------------------------- | ------------------- |
| ICF Global ID, credential                       | The member, support, Director | Membership Director |
| Join a duplicate                                | Support, Director             | Membership Director |
| Offer a record to an existing account           | Support, Director             | Membership Director |
| Move an account after the member lost the email | Support, Director             | Membership Director |
| Suspend, lift a suspension, close               | Membership Director           | President           |

An invitation to an address that has no account yet needs only the Membership Director. The person must then confirm the record themselves.

**Decision, identity:**

- The Chapter ID never changes, whatever happens to the Global ID, credential, renewal year or tier.
- A new Global ID or credential ends the old one and keeps it in the history. Evidence is kept with its date. Evidence without an end date is
  recorded as Unclear, never as Valid.
- Global, Chapter and billing status are separate. Billing status is calculated from issued invoices and says Not invoiced when there are none.
- A tier change is refused until tiers and fees are approved (D02).

**Decision, duplicates:** joining closes the duplicate and links it to the record that stays. Nothing is deleted. Its invoices, payments and
history stay where they are and are read through the link. It is **held**, cannot be approved, and each attempt is audited when:

- both records have a Chapter ID, or the one to be closed has it;
- both were members, both have an account, or they have different verified Global IDs;
- the only evidence is a name or email, or the evidence named is missing;
- one of them was already joined.

**Decision, Chapter status:** a payment activates a membership and never a person by hand (P18). Lapsing and renewal wait for D03 (P16).
Suspending, lifting and closing work only while `STATUS_CHANGES_MODE` is open. **Staging and production refuse to start with it open** until
D28 is answered.

**Decision, access by status (draft):** read on every request, so a change works at once.

| Chapter status                                | What the member can open                                    |
| --------------------------------------------- | ----------------------------------------------------------- |
| Active, inside a term                         | Everything open to members                                  |
| Pending, lapsed, or Active with no term today | Own record, invoices and receipts                           |
| Suspended or closed                           | Own record and past receipts, and may correct their details |

**Decision, accounts:**

- An existing member gets an emailed link, chooses a password and confirms that the record is theirs. The offer lasts 14 days.
- A changed email works only after its link is used from the new address. The old address is told and every session ends.
- After a lost email, both addresses get a message, the new one must be confirmed, and the old password stops working. Two-step verification
  stays on. An account with a staff or Board role is recovered on Staff access instead.

**Why:** a wrong merge or a taken-over account is much harder to repair than a request that waits. Keeping the duplicate means that a mistake
can still be seen.

**Consequences:**

- A joined record cannot be separated in the portal. A mistake needs a reviewed correction.
- Two records that both have a Chapter ID cannot be joined at all. ICF Nigeria must say what to do with them (D06).
- A member who lost both their email and their second step still needs a rule. Two-step is optional for members.
- A changed policy means a new migration as well as code, because the database repeats these rules.
- To go back to P12, redeploy the previous build and leave the new tables. P12 does not check Chapter status when it opens a page, and
  does not know that a record was joined. Update the app and the worker together.
