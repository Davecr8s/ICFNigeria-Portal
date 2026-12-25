# Runbook: money to check, refunds and other corrections

For the Finance Director and the President. **The rules are a draft until D07.** The portal never sends money: a person makes a refund at the bank or the
payment provider, and records it here afterwards.

## What to choose

| What happened                                            | Where to start                               | What to ask for                                      |
| -------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------- |
| Paid twice, or paid after the invoice was cancelled      | Finance, **Money to check**, "Extra money"   | **Record as received**. Then a refund of the credit  |
| The provider reported another amount or currency         | **Money to check**, "Does not agree"         | **Close this question**, once you know what happened |
| A notice about a payment that the portal does not know   | **Money to check**, "Other notices"          | **Close this question**                              |
| The member should get money back                         | **Member accounts**, the person, the payment | **Refund**                                           |
| The bank or provider took the money back after a dispute | The same                                     | **Chargeback**, with the dispute reference           |
| The payment is on an invoice where it does not belong    | The same                                     | **Reversal**. All of it becomes credit               |
| A member may pay in parts                                | The invoice, **Instalments**                 | Parts that add up to the balance exactly             |

## A refund, step by step

1. Finance asks, with a reason and evidence. Leave out account and card numbers.
2. The President decides on the **Finance approvals** page. Nothing has moved yet.
3. Finance makes the refund at the bank or the provider, for exactly that amount.
4. Finance opens it under **Corrections**, "Refund to make", and records the reference, the day and what shows it. Only now does the balance change.
5. If it will not be made after all, **stop the refund** with a reason. Never stop one that was sent.

**Before step 3, look whether the refund was made already.** The portal refuses the same reference twice, but it cannot see the bank.

## When something is refused

- "Already has a correction that is not finished": finish or stop that one first.
- "More than is left": part of the payment already went back.
- "Reference was already used": probably a duplicate. Compare both before you go on.
- "Several invoices": one transfer paid for several people. It can only be reversed as a whole, or refunded from its credit.

## After dues went back

The membership does not change. The Membership Director gets a message and sees the person under **Membership reviews**. The review closes by itself if the
dues are paid again. To suspend or close the membership, ask for a status change on the member's page: a second person decides.

## For the technical contact

- **Switching off:** `CORRECTIONS_MODE=closed` stops new requests, decisions and instalments. An approved refund that was already sent cannot be recorded
  until it is open again, so record those first.
- **A wrong correction** is never edited. Refunds and chargebacks that were recorded by mistake need the technical contact and the product lead, because no
  screen adds money back.
