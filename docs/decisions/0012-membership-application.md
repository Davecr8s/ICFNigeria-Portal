# 12. The membership application

Status: accepted for the design. The field list waits for D05, the privacy notice and retention for D21, the mailbox for D18
Date: 24 December 2026
Type: architecture
Answers: MEM-01, MEM-02. Builds on decisions 9, 10 and 11
Decided by: product lead, with the P10 plan

**Decision, starting:**

- A person gives only an email address. Choosing a password through the emailed link proves the address and gives the Applicant role.
- The screen gives the same answer for every address. Only the owner of a known address learns, by email, that an account exists.
- Someone whose Applicant role was removed cannot give it back to themselves. Staff who want to apply must be given the role.

**Decision, the application:**

- Four steps: about you, coaching, documents, check and send. Each completed step is saved. A stale tab is told, never merged.
- One open application per person. Sending it creates the timeline entry, agreements, alerts and audit record together, once. A repeat gives the same
  reference and changes nothing.
- The reference is random and permanent. After sending, only withdrawing is possible. After a withdrawal the person may start again.
- Credentials and the ICF Global ID are stored and shown as claims. Nothing here verifies them.
- Sending creates no member, Chapter ID or invoice.

**The field list is a draft (D05):**

| Step      | Required                                             | Optional                       |
| --------- | ---------------------------------------------------- | ------------------------------ |
| About you | Full name, phone, city, country                      | Other names, birthday          |
| Coaching  | ICF credential or None, ICF Global member yes or no  | ICF Global ID, niche, LinkedIn |
| Documents | One, if a credential or Global membership is claimed | Up to five in all              |
| Send      | Details are true, privacy notice read, Global check  |                                |

**Decision, possible duplicates:** when an application is sent, its email, phone, Global ID, LinkedIn and names are compared with members and with
other sent applications. A match is a hint for Membership. Nothing is merged and the applicant is not told.

**Decision, opening:** `APPLICATIONS_MODE` is closed unless set. Production refuses to open without an approved privacy notice and its version,
the Membership mailbox, email, storage and scanning. Elsewhere a labelled placeholder stands in for the notice, and that is recorded with the agreement.

**Why:** the application is the first place where strangers send personal details. It must collect little, survive a poor connection
and never make a claim look like a fact.

**Consequences:**

- Real applications stay closed until D05, D18, D19 and D21 are answered.
- Drafts, and accounts of people who asked for a link and never came back, are kept until D21 sets a period.
- Whether a declined person may apply again is not decided, so the portal does not allow it yet.
- Email addresses with accents or other alphabets before the @ are refused with an explanation, because the sign-in library does not support them.
- Every member is compared when an application is sent. That is fine for a chapter's size, not for tens of thousands of records.
- Update the app and the worker together, before opening. **To go back, first close applications and wait until no message is queued:**
  the P09 worker would cancel message kinds it does not know. Then redeploy the previous build and leave the new tables.
