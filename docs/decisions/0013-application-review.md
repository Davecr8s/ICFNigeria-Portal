# 13. Reviewing applications

Status: accepted. The Board's written confirmation of who decides (D10) has not been seen
Date: 24 December 2026
Type: policy and architecture
Answers: D10, MEM-03. Builds on decisions 9 to 12
Decided by: product lead on 24 December 2026, in line with the proposal. D10 belongs to the Board; keep its written confirmation outside
the repository

**Decision, who does what:**

- The Membership Director alone approves or declines. The Board sees totals by result, with no name, reference or reason.
- Membership support may say who looks after an application, record what a document shows and ask for information. It cannot decide.
  This follows the draft role matrix and still needs D15.
- Nobody can work on their own application, even with the right role.

**Decision, the review:**

- Asking, approving and declining each need a reason, and record the person and time. The applicant sees the words of a request. They are told
  the result of a decision but never its reason, a finding or a staff name.
- Emails use the same neutral words for an approval and a decline, and send the person to sign in.
- Each time an application is sent, its answers and documents are kept as a numbered version. A reply adds a version and changes no earlier one.
- Approval needs a finding on every document, an accepted document if a credential or Global membership is claimed, and a statement that possible
  duplicates were checked.
- A finding is about a document. It does not verify a credential or an ICF Global ID, which belongs to P13.
- Two people cannot decide over each other. The second is told that the application changed.
- Membership never sees a draft, only how many exist.

**Decision, after approval:** the portal creates a pending member record. It gives no Chapter ID, invoice, membership term or member access. If no
approved joining fee is in force, the application shows **Held: no approved fees**. This is worked out each time from the fee records, so it cannot
become out of date. Once fees are approved, it shows that invoices are not available yet (P15).

**Why:** the proposal gives the decision to the Membership Director, while one discovery response listed it as the Board's. One accountable person
decides, and an approval can never be mistaken for a membership.

**Consequences:**

- If the Board decides otherwise, replace this record and change `application:decide` in the policy. Earlier decisions keep their history.
- A declined person still cannot apply again, because ICF Nigeria has not decided whether and when they may.
- A decision cannot be undone in the portal. A correction needs a rule from ICF Nigeria first.
- An application that P10 sends while the new tables are in place still gets its first version, from a database rule.
- Update the app and the worker together. **To go back to P10, first close applications and wait until no message is queued:** its worker cancels
  message kinds it does not know. Then redeploy the previous build and leave the new tables. P10 has no reply screen, so
  anyone who was asked for information must wait until P11 returns.
