# 23. Receipts and reconciliation

Status: accepted for invented data. A draft of ICF Nigeria's rules until D30 and D31, and D09 and D25 for real files
Date: 25 December 2026
Type: policy and architecture
Answers: FIN-10 to FIN-13 and part of SEC-05. Builds on decisions 9, 20, 21 and 22
Decided by: product lead on 25 December 2026, by approving the P21 plan. D25 and D31 still belong to Finance, D09 and D30 to Finance and the President

**Switch:** `RECONCILIATION_MODE`, closed by default. It needs `INVOICES_MODE`, and staging and production refuse to start with it open. Closed, nobody can add a payout
report, agree one with the bank, or explain or accept a difference. Receipts, lists and exports stay available.

**Decision, receipts:** each share of a payment on an invoice has one receipt with its own number, given when the payment is recorded and never before. It shows payer, beneficiary, purpose, amount, day,
references, the separate invoice, and what was left to pay at that moment. It is a private page that prints well, not a stored file, so no PDF package was added. Only the
beneficiary and the Finance Director can open it, and every opening is recorded. A receipt that belongs to someone else looks the same as one that does not exist. A later refund
does not change it: a notice above it says so. The issuer is only "ICF Nigeria" until D31.

**Decision, two separate facts:** "payment confirmed" comes from the provider or the bank transfer. "Reached the bank" comes only from the bank's own line: the transfer itself, or the line of an
agreed payout. A receipt says plainly that it does not show the second.

**Decision, payouts:** Finance adds one CSV file for each payout in one set layout, and types the totals from the provider's page. Every line must add up, and so must the file. The same file,
payout or line is refused twice. Lines find their payment only by the provider's own reference, never by amount or name. A report never records, changes or activates anything.

**Decision, the bank:** a person agrees a payout with one unused bank line of exactly the net amount and currency, on the payout's day or later. If the bank does not name the payout, they say
how they know. This is final.

**Decision, bank columns:** Finance says once which column of a bank's file holds what, sees the result, and keeps it for that account. This reads different files. It does not prove that ICF Nigeria's bank or
provider can be read: no real sample was seen (D09).

**Decision, differences:** the portal lists nine kinds, such as an unknown payment, another amount or day, money taken back that nobody recorded, a payment left out of payouts, and a payout that is not in the bank. One goes
away by itself once the records agree. Otherwise Finance explains it with evidence and the President accepts it. No amount is changed to make it fit. There is no time limit in days, because nobody has set one.

**Decision, exports:** only the Finance Director, for at most a year, with a reason and a password and code from the last 10 minutes. Text that a spreadsheet would run is made harmless, and
amounts stay numbers. There are no email addresses or phone numbers. Bank descriptions are copied as written and can name people.

**Why:** the provider pays many payments in one sum after its fees, so one bank line says nothing about members. Bank narration cannot be promised to hold our own fields. The portal's report puts member and purpose
beside each bank line instead, which Finance still has to accept (D25).

**Consequences:**

- A payout with a net of zero or less cannot be added yet.
- A report shows a period as it stands now. Months are not closed, so a later refund changes an earlier month's report.
- The Finance Director's own payment needs someone else to explain a difference, and that role has no stand-in (D08).
- A wrong agreement between a payout and a bank line cannot be undone in the portal.
- To go back: set `RECONCILIATION_MODE=closed`. To go back to P20: redeploy the previous build. New receipts, payouts and columns stay in the database.
