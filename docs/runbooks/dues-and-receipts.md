# Runbook: fees, dues, renewals and receipts

For the Finance Director, the Membership Director and the President. **No fee, tier, date or rule in the portal is approved** (D02, D03, D06, D07, D24, D31). This runbook says how they are entered, never what they are. Rules behind it: decisions [17](../decisions/0017-fees-invoices-and-activation.md), [18](../decisions/0018-renewals.md) and [23](../decisions/0023-receipts-and-reconciliation.md).

## From a decision to a fee

| Step | Who                            | What                                                                                                         |
| ---- | ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| 1    | ICF Nigeria                    | Decides amounts, tiers, the membership year and the days, **in writing**                                     |
| 2    | Finance or Membership Director | Enters exactly that under "Fees", and names the written decision in the reason                               |
| 3    | President                      | Compares every line with the written decision and approves or returns it. Never somebody who prepared it     |
| 4    | Portal                         | Uses the fees on the days they are in force. An approved version never changes: a new price is a new version |

Never enter a fee "for now" on the live portal. A wrong approved fee makes wrong invoices, and each has to be voided by hand.

## Which tier somebody gets

The portal works out the tier from the approved fees and the evidence that Membership reviewed. **Nobody can type it in.** If no tier fits, or more than one, or the ICF Global status is only claimed, unclear or out of date, no invoice can be made. Membership looks at the evidence first: see [verification](verification.md).

## When a membership starts, renews or ends

| What happens       | Only when                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Starts             | The application is approved, the evidence is clear, the dues are paid in full and there is a Chapter ID |
| Is renewed         | The dues of that year are settled in full, by confirmed payments, an approved exemption, or both        |
| Lapses             | The last day to pay has passed and nothing at all was paid. The ID and the history stay                 |
| Waits for a person | A part was paid, or the evidence changed, or the dues went back                                         |

Nobody can do any of these by hand. If it does not happen within ten minutes after a payment, look at what the member's page says is missing.

## Exemption and instalments

- An exemption excuses the whole remaining balance of renewal dues. Finance asks, the President decides, and neither may be the person who benefits.
- Instalments are parts that add up to the balance exactly. A receipt for a part does not start or renew a membership.
- Who may get either is not decided (D07). Until then ask the Board before you ask the President.

## Receipts

- One receipt for each share of a confirmed payment on an invoice, with its own number. The portal makes it. **Nobody can make, change or delete one.**
- It names the payer, the person it is for, the purpose, the amount and the day. If a company paid for five people, there are five receipts.
- "Confirmed" and "reached the bank" are two facts. The receipt says only the first.
- Corrected later? The receipt says so when it is opened again. A copy that somebody printed does not.
- Money that is kept as credit has no receipt until it is on an invoice.
- **The legal name, address, tax details and wording are not approved (D31).** Do not send receipts to an authority before that.

| A member says                | Look at                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| "I paid and have no receipt" | "Online payments" for the reference. Then "Bank transfers" for the amount and the day |
| "My company needs one"       | The member can print it. It names the payer already                                   |
| "The name is wrong"          | The receipt keeps the name of that day. Correct the member record for the future      |

## For the technical contact

`INVOICES_MODE` and `RENEWALS_MODE` open these features. The code refuses both on production until the decisions are made. On staging they may be opened for a test: see the [settings](../handover/settings.md). Closing them later stops new invoices and renewals. Receipts stay.
