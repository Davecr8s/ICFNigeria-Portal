# 10. Sign-in, access approval and audit

Status: accepted for the design. The roles and limits in it wait for D15
Date: 24 December 2026
Type: architecture
Answers: SEC-01, SEC-02, SEC-03, GOV-05. Prepares D15, does not answer it
Changed by: [decision 35](0035-leadership-handover.md), which adds a handover in one step and a recovery
Decided by: product lead, with the P08 plan

**Decision:**

- Two-step verification belongs to the **session**. A staff or Board role works only in a browser that entered a code. No
  device is remembered.
- Sessions end after 20 minutes without activity, and after 8 hours at most. A dialog warns two minutes before and offers to stay
  signed in. Typing, clicking and touching count as activity. The server keeps the time; the browser only shows it.
- Three wrong passwords block that account for 15 minutes. The product lead set both rules on 24 December 2026.
- Changes to access also need the password and a code entered within the last 10 minutes.
- The President and the Secretary give access together: one asks, the other approves. Either can remove access at once, and the
  other reviews it afterwards. Nobody can change their own access.
- New staff choose their own password from an emailed link. No officer ever sees or sets one.
- The database repeats the main rules: approval before use, two people, nobody for themselves, and no edited or deleted history.
- When the President or the Secretary is the person concerned, the **super admin** approves instead of the other officer. This is the
  IT administrator role, not a new one. It covers a new officer, a lost phone, and the review of an officer's removal. It cannot start
  a request, remove access or decide anything else. Chosen by the product lead on 24 December 2026.
- Delegation is built but switched off until D15 is answered.

**Why:** a leaving officer or a stolen laptop must lose access at once, and no single person should be able to give access.

**Consequences:**

- The super admin fills the gap for one absent officer. If **both** offices are empty, nobody can ask, so the Board still needs a
  recovery rule. The super admin's power must also be ratified with the role matrix (D15) before real accounts exist.
- An all-powerful account was not built. One person who can do everything would defeat the two-person rule.
- An unanswered warning still loses unsaved text, so the long application form (P10) should save drafts. Without scripts nothing
  reports activity, so a session then ends 20 minutes after sign-in. Data protection law sets no number of minutes.
- Three wrong passwords for one address block it for 15 minutes, so a stranger could briefly lock someone out. We accept this over
  unlimited guessing. Codes still allow ten tries in 15 minutes.
- The sign-in library checks codes but does not limit guesses inside a session or stop a code being used twice. Our own hooks add both,
  so test them again whenever the library is updated.
- To go back, redeploy the previous build and leave the new columns and tables. Everyone signs in again.
