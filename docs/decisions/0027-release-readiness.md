# 27. Release 1A readiness

Status: accepted for the checklist and the checks. The release itself is not approved
Date: 25 December 2026
Type: policy and architecture
Answers: the preparation of OPS-09, and the part of OPS-03, OPS-06, OPS-07, UX-02 and SEC-01 to SEC-09 that one computer can show
Decided by: product lead on 25 December 2026, by approving the P25 plan. ICF Nigeria has not decided anything here

**Decision, no-go:** Release 1A stays on the development computer with invented data. The reasons, and who can remove each, are in the [checklist](../release-1a-readiness.md).

**Decision, the checklist follows the records:** it is written by a command. An item cannot be "Met" while a decision it needs is open or a requirement has not passed acceptance. The answer is "Go" only when every item is met,
Gate 0 has passed, no case is blocked or failed, and four people have signed.

**Decision, "Go" permits nothing:** a deployment, real data, invitations and live payments each need a written approval of their own (P38).

**Decision, renewals meanwhile:** they stay on the route the Board approves, with one reference each, and go into the portal once, later (decision 26). If D01 is not approved by 1 January 2027, the checklist says so. We choose no route.

**Decision, limit on payment notices:** 20 refused notices in a minute make a network address wait one minute. Only refused ones count, so a busy provider is never slowed. The count is in memory, because a flood must not write to the
database.

**Decision, errors in the log:** the text of a database error is never written, because it repeats the values of the query. Its code and place are.

**Why:** a release under pressure in January is the likeliest moment to skip a check. A list that nobody can turn green by hand makes that visible.

**Consequences:**

- The limits of size and time in the usability test are our own, to notice a page that grows. The agreed ones wait for D20.
- With several copies of the portal, each would count for itself. The host should add its own limit in front.
- A fault in the database is harder to read in the log. The code and the place are enough to find it on a development computer.
- The runbook for operations stays a draft until its contacts are confirmed.
- The checks of P34 to P38 are repeated on staging before a live release, and again for Release 1B.
- **To go back to P24:** redeploy its build. The database did not change.
