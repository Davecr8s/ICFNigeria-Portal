# 22. Bank transfers and joint approval

Status: accepted for invented data. A draft of ICF Nigeria's rules until D08 and D27, and D07 for extra money and parts
Date: 25 December 2026
Type: policy and architecture
Answers: FIN-08, parts of FIN-04, FIN-06 and FIN-11. Builds on decisions 9, 17, 20 and 21
Decided by: product lead on 25 December 2026, by approving the P20 plan. D08 still belongs to the Board, and D27 to Finance and the President

**Switch:** `TRANSFERS_MODE`, closed by default. Staging and production refuse to start with it open. Closed, nobody can add a statement or evidence,
propose, assign or approve. Everything recorded stays readable.

**Decision, what proves that money arrived:** only the bank's own line. Finance adds a statement as a CSV file with one set layout. The opening balance and
the lines must give the closing balance, or nothing is added. A day that an earlier statement of the same account covers must have exactly the same lines
again. The same file is refused twice. ICF Nigeria's bank has given no sample (D09), so no bank's own layout is guessed.

**Decision, unallocated first:** every line of incoming money starts as unallocated and stays so until people decide. The portal never matches one by itself.
It shows a hint when the bank text names an invoice, and never one from a person's name. It warns when another line looks the same.

**Decision, evidence:** a slip, letter or bank advice gets its own number, such as EVD-000001. It supports a proposal and never records money. The same
document is refused twice. A better copy replaces the earlier one, which stays on record.

**Decision, who does what:** a proposed new role, **Finance support**, prepares. It says who paid, for which invoices, how much each, with evidence and a
reason. The Finance Director and the President then each approve, in any order. This applies to every bank transfer, also one that looks clear.

- Nobody approves what they proposed, or a transfer that pays their own invoice. One person with both roles counts once.
- Sent back, a proposal is closed. The next one is a new version and needs both approvals again.
- If the evidence is replaced or removed, that version cannot be approved any more.
- The Finance Director can give a transfer to somebody, with a reason. From then on only that person can propose.

**Decision, shares:** one payer may cover up to 20 invoices. The shares, and any credit written down, equal the transfer to the kobo. A share is at most what
its invoice owes. A part needs approved instalments. Extra money becomes credit only when the proposal says so.

**Decision, once:** the second approval records the payment, every share, the receipt numbers, the messages and the audit entries together, or none of them.
Balances are looked at again at that moment. If an invoice was paid online or cancelled in the meantime, nothing is recorded and the proposal ends. If an online
payment is still on its way, the approval waits. A bank line that names an online payment cannot be matched. A payout of the payment provider can be marked as
one, so nobody matches it. A confirmation that arrives after the transfer is held as extra money (decision 21). The database enforces all of this too.

**Why:** a wrong match gives one member another member's money. A name or an amount can fit two people. Two offices that look for themselves, and a third person
who prepares, is the only reading of the proposal in which nobody checks their own work.

**Consequences:**

- Three different people are needed. When the Finance Director or the President is away, transfers wait. Stand-ins are part of D08 and are not built.
- A transfer for the Finance Director's or the President's own dues cannot be approved until there is a stand-in.
- A match approved by mistake is never edited. It is reversed as a whole or refunded from its credit (decision 21). Credit cannot move to another invoice.
- The database still accepts a bank payment that has no proposal and whose line never had one, as P03 designed for clear transfers. No code in the portal can
  create one. If the Board ratifies approval of every transfer, close that in the database too.
- Statements are in naira only, and gaps between two statements are not reported. Settlement and reconciliation come in P21.
- To go back: set `TRANSFERS_MODE=closed`. To go back to P19: redeploy the previous build. It does not know the Finance support role, so remove that role from
  people first. The records and columns stay.
