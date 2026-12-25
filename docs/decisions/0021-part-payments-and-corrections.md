# 21. Part payments and corrections

Status: accepted for invented data. A draft of ICF Nigeria's rules until D07, and D28 for the effect on a membership
Date: 25 December 2026
Type: policy and architecture
Answers: FIN-07, FIN-09, parts of FIN-04, FIN-06, MEM-04 and MEM-11. Builds on decisions 9, 17, 18, 19 and 20
Decided by: product lead on 25 December 2026, by approving the P19 plan. D07 still belongs to Finance and the President

**Switch:** `CORRECTIONS_MODE`, closed by default. Staging and production refuse to start with it open. Closed, nobody can ask, decide or record, and
only the whole balance can be paid. Everything recorded stays readable.

**Decision, part payment:** the balance is always the exact total less what counts, in kobo. A membership starts or renews only when nothing is owed. A
member pays the whole balance, unless the President approved instalments for that one invoice. The parts add up to the balance exactly. A member
then pays the next part or the whole rest. A payment that was applied fills the parts in order, so a refund opens a part again.

**Decision, extra money:** a second payment, or one for a cancelled invoice, is held. Finance may record it as received, with a reason. It settles what the
invoice still owes, and the rest shows as credit. Credit can be refunded. It cannot move to another invoice.

**Decision, money that does not agree:** another amount or currency, or an unknown reference, goes on one list with what was expected beside what was
received. There is no way to match it anyway. Finance says what became of it, with evidence, and the President agrees. That closes the question and
records no money.

**Decision, corrections:** the original payment, its shares and its receipt never change. A correction is a new entry linked to it.

| Kind       | Who asks and who approves    | When the balance changes                                                                |
| ---------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| Refund     | Finance asks, President says | When Finance records that it was made, with the outside reference, the day and evidence |
| Chargeback | The same                     | On approval, because the bank already took the money. The dispute reference is needed   |
| Reversal   | The same                     | On approval. The whole payment leaves the invoice and becomes credit. No money moves    |

One correction may be open for each payment. An outside reference is used once. Nobody can return more than was paid. Credit goes back first, then money
on the invoice. A person never asks for, decides or records a correction of their own payment. The database enforces all of this too.

**Decision, no money leaves the portal:** the contract with a provider can open a checkout and ask about it, and nothing else. A test fails if code that
could send a refund or a transfer appears.

**Decision, membership:** when dues that made or renewed a membership are open again, nothing about the membership changes. A review opens for the
Membership Director, and automatic lapsing waits for that person. The review closes when the dues are settled again, or when the Director records a decision.
Suspending or closing still needs the separate request and a second person (decision 15). Lapsing also waits while agreed instalments are in force.

**Why:** ICF Nigeria has not said who may pay in parts, what happens to extra money, or who approves a refund. The draft takes the most cautious
reading each time: nothing is assumed, two people agree, and no access is lost without a person.

**Consequences:**

- A year that was already recorded as renewed never lapses by itself afterwards, even if all its dues went back. Only a person can act on it.
- A transfer that paid several invoices can only be reversed as a whole, or refunded from its credit. Splitting waits for bank matching (P20).
- One approver is a proposal. More approvers mean changing the rule, not the records.
- A receipt number stays valid as proof of what was received. Members and Finance see "corrected later" beside it.
- To go back: set `CORRECTIONS_MODE=closed`. To go back to P18: redeploy the previous build. Its screens then ignore instalments and reviews, so close
  them first. The records and columns stay.
