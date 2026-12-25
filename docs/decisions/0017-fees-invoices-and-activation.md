# 17. Fees, invoices and activation

Status: accepted for invented data. Every fee, tier, date and approver waits for D02, D03 and D07
Date: 24 December 2026
Type: policy and architecture
Answers: FIN-01, FIN-02, FIN-03, the invoice part of FIN-04, and the P15 parts of MEM-04 and MEM-10. Builds on decisions 9, 13 and 15
Changed by: [decision 18](0018-renewals.md), which lets a member issue their own renewal invoice
Decided by: product lead on 24 December 2026, by approving the P15 plan. D02, D03, D06 and D07 still belong to ICF Nigeria

**Decision, the fees (draft until D02):**

- The Finance Director or Membership Director prepares a schedule. The President approves it as the Board's delegate, and nobody approves what
  they helped to prepare. Approved fees never change: a new price is a new version, and the old one ends the day before.
- A schedule holds the days on which it can be used, the currency (naira), the membership year with its first and last day, the due date, and the
  fees. A fee for dues has a tier. An annual fee also says which ICF Global statuses lead to it.
- The portal suggests no price, tier, date or exception. A fee of zero is refused until D07 is decided.

**Decision, the tier:** the portal works it out from the approved fees and the reviewed evidence. Nobody can type it in.

| Evidence                                                             | Result                               |
| -------------------------------------------------------------------- | ------------------------------------ |
| Valid and in date, expired, or not claimed, as reviewed              | The tier approved for that status    |
| No finding, no claim, and the approved application says "not Global" | The tier approved for "not claimed"  |
| Claimed, unclear, out of date, valid without an end date, or nothing | Held. No invoice until someone looks |
| No tier, or more than one, fits                                      | Held                                 |

**Decision, invoices (draft until D03):**

- The Finance Director looks at a preview and issues each invoice. Nothing is issued automatically. If anything changed after the preview, the
  portal refuses and asks for a new one.
- An issued invoice keeps its own copy of the names, tier, status, year, dates, lines and amounts. Nothing changes it later. A mistake is
  voided with a reason and replaced, both stay on record, and it cannot be voided once money is on it.
- The number is `INV-` and digits. It says nothing about the person. Gaps are normal. No number is used twice.
- Dues are alone on their invoice, and a person has one for each year. Other purposes have their own invoices and never affect membership.

**Decision, activation (draft until D03):** a pending member becomes active only when all of these hold at the same moment: the application is
approved, the evidence is clear and still leads to the invoiced tier, the dues invoice is paid in full by verified payments, the record has a
Chapter ID, and the term is not over. The portal does it by itself, once, and writes the proof, term, status, access, audit entry and message
together. Nobody can press a button for it, and the database refuses the status without the proof. A part payment, another purpose, a void
invoice or an exemption does not count.

`INVOICES_MODE` is closed by default. **Staging and production refuse to start with it open** until D02 and D03 are answered.

**Why:** dues that stand alone make "paid in full" clear without a rule for sharing money between purposes. Copying onto the invoice means that
nobody has to rebuild an old price. Holding unclear people costs time, but guessing a tier would charge someone the wrong amount.

**Consequences:**

- No new applicant can become active yet, because a Chapter ID needs D06 and payments come in P17 to P20.
- If the evidence changes after payment so that another tier fits, activation stops for a person to look. What happens to the difference is D07.
- Conditions use only the ICF Global status. If D02 also uses credentials, conditions must be extended first.
- A paid renewal does not extend a term until P16. An organisation that pays gets no message or account.
- An import may still set the first status of an existing member, as decision 14 describes, without an activation.
- To go back to P14, redeploy the previous build and leave the new columns. The database then still refuses incomplete fees and invoices.
