# 26. The January register and the acceptance suite

Status: accepted for invented data. The register itself waits for D01, balances and terms for D02, D03 and D07, stand-ins for D32, and acceptance for D16
Date: 25 December 2026
Type: policy and architecture
Answers: MIG-05 and the import part of MIG-06, and the developer part of OPS-08. Replaces the January row of decision 25
Decided by: product lead on 25 December 2026, by approving the P24 plan. The Finance Director and Membership Director still have to confirm the rules

**Decision, two directors:** the Finance Director and the Membership Director both approve, whoever comes first. Neither may have added or checked a sheet, asked for the approval, or have a renewal of their own in it. The person
who asks may be in the register, because asking decides nothing. The Membership Director sees totals, names and who still owes, but no amount of a single person.

**Decision, all or nothing, once:** the three sheets go in together or not at all. The request holds a fingerprint of everything that would be added. If a sheet, a member or a decision changes, the request ends. The same year, renewal,
payment number, bank reference or receipt number cannot go in twice.

**Decision, beside the ledger:** a January renewal is not an invoice, payment, receipt or membership period of the portal, and is in no total of the ledger. Members see their own, with the receipt number they already have.

**Decision, no double billing:** a person in the register gets no invoice for dues, reminder or unpaid line for that year. A register with someone who already has such an invoice is refused. A bank line with the reference of a counted
payment shows "In the January register" and cannot be matched.

**Decision, nothing by itself:** unpaid and part-paid people are listed for the directors. The portal does not bill the rest or extend a membership from the register until D02, D03 and D07 are answered.

**Decision, the acceptance suite:** cases have permanent IDs and name the tests that prove them. A command runs them and writes the register. Only tests that ran and passed count, blocked cases say why, failures stay on record, and the
column for the owners' acceptance is never filled in by a program.

**Why:** a wrong or repeated import would bill people twice or show money that is not there. The database enforces these rules too, so a fault in the portal cannot get around them.

**Consequences:**

- With one person in each role, Finance support must add every sheet, and a director who is in the register blocks it. D32 must name stand-ins before the cutover.
- No sheet says which membership year it is for. A person types it, and both directors see it before they approve.
- An added register cannot be corrected or removed in the portal. Going back means restoring the backup, as the [cutover runbook](../runbooks/cutover.md) says.
- One bank transfer that paid for several people has one bank reference. Those rows are held, as in decision 25, until Finance gives each a reference that can be told apart, or the rule gets an exception.
- A counted payment without a bank reference cannot be recognised on a later bank statement. The register asks for one.
- Production refuses to start with `HISTORY_MODE` open, so nothing real can go in before P38.
- **To go back to P23:** end or withdraw a waiting request, set `HISTORY_MODE=closed`, and redeploy the previous build of app and worker together. The new tables stay, unused. The database still
  refuses a second invoice for people in an added register, but P23 cannot say why.
