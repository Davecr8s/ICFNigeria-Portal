# 24. Dashboards, exports and measures

Status: accepted for invented data. Several rules behind the figures are drafts until D03, D05, D07, D08, D24, D28 and D30, and targets wait for D29
Date: 25 December 2026
Type: policy and architecture
Answers: MEM-16, FIN-14, GOV-01, the rest of MEM-17, FIN-12 and SEC-05, and prepares OPS-10. Builds on decisions 13, 15, 17, 18, 20, 21, 22 and 23
Changed by: [decision 36](0036-board-totals-notices-and-resources.md), which groups the Board figures, adds governance and hides percentages about very few people
Decided by: product lead on 25 December 2026, by approving the P22 plan. The meaning of each draft figure still belongs to the owner shown beside it

**Decision, one register:** every figure is defined once, in `src/modules/reporting/figures.ts`, with its meaning, period, source, owner, next action and permission. The page shows all of it under
"What this counts", with the time it was read. A page never counts something by itself.

**Decision, a figure is its list:** a staff figure is the number of results of the list that its link opens, from the same query with the same filter. It cannot differ from the list except by what changed between
two clicks. Nothing is stored or cached. Each figure loads alone, so a slow or broken one does not hold back the rest. One that fails says so and never shows a zero.

**Decision, who sees what:** Membership sees statuses and work, never amounts. Finance support sees only transfers. An approver sees what waits for a decision on staff home. The
President, Vice President and Board members see totals, with no name, link or download. Each figure asks for its own permission on the server, also when its list is open to more roles.

**Decision, meanings (drafts):**

- An ICF Global mismatch is a pending, active or lapsed member whose newest status is expired, not known or only claimed, or says "not claimed" beside a verified ICF Global ID (D03).
- A profile is complete when the member is asked for nothing more on their own page. Their ICF Global ID does not count, because not everyone has one (D05).
- Growth is read from the history of Chapter status: new, returned, and left. Suspended and closed count as left (D03, D28).
- Money received uses the day it was paid, in Lagos. A later refund changes an earlier period. Currencies are never added together.
- Work to do is always everything open now. Only growth and money received follow a chosen period, this month at first and a year at most.

**Decision, exports:** two new files. The Finance Director can download the invoices of one status, with paid and owed amounts. The Membership Director can download the member list of one status: name,
Chapter ID, record number, Chapter status, ICF Global status, and whether there is an account. Neither holds contact details. The payment list now follows its chosen status too. Each needs a reason and a password and code from the last 10 minutes, and is
recorded with its status and number of rows. Words typed in a search do not narrow a file, and the page says so: they can be a name, and the audit record must not hold one.

**Decision, measures:** the measures of proposal section 11 have a page with a meaning and an owner each. A value comes only from records. Where the portal cannot measure something, the page says why. No
starting value or target is shown or stored until ICF Nigeria agrees them (D29).

**Decision, invented data:** every signed-in page outside production carries the words "Invented data. This is not the live portal."

**Why:** two numbers for the same thing destroy trust in both. A figure without a meaning, an owner and a list behind it cannot be acted on.

**Consequences:**

- The pages run many small queries. With a much larger organisation, some may need an index or a stored total.
- A link counts what is true when it is opened, so a busy list can differ by one from the figure clicked a moment before.
- The list of open membership reviews and the approval lists show at most 100 records each.
- "Payments with a known member and purpose" counts payments of every kind, not only dues, and not amounts.
- To go back: redeploy the previous build. There is no migration, and downloads that were recorded stay in the audit history.
