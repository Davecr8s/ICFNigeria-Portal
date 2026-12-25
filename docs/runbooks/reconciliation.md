# Runbook: payouts, differences and reports

For the Finance Director and the President. **Who accepts a difference is a draft until D30.** The provider's and the bank's real files were not checked yet (D09).

## Each payout

1. **Finance**, **Provider payouts**: send one CSV file for one payout, with the first row `Reference, Paid on, Kind, Currency, Gross, Fees, Net`.
2. Wait for the check and reload. Copy the three totals from the provider's own page, not from the file.
3. Add the bank statement for those days: see [bank transfers](bank-transfers.md).
4. Open the payout, compare the bank line with the statement, and press **This is the payout**. You cannot undo this.

If the bank shows another amount, no line is offered. Ask the provider why. Never change an amount.

## A bank file with other columns

Send it under **Bank statements** and open **Choose the columns of this file**. Compare days and minus signs with the bank's own statement before you keep them. The month is never read first.

## Differences

| It says                                  | Look here first                                                 |
| ---------------------------------------- | --------------------------------------------------------------- |
| The portal has no such payment           | Online payments and payment notices, then the provider          |
| Another amount or currency than recorded | The provider's page for that payment                            |
| Another day than recorded                | Usually only a different way of counting days. The money agrees |
| Money taken back that is not recorded    | Ask for a correction first: see [corrections](corrections.md)   |
| Not in any payout                        | The provider's next payout, then the provider                   |
| Something other than a payment           | The provider: ask what the line is for                          |
| Payout in the bank without a report      | Get the report of that payout and add it                        |
| Payout not in the bank                   | The bank statement for the days after it                        |

Put the records right first. Explain a difference only when that is impossible. Say why, and where you saw it. The President accepts or refuses under **Finance approvals**.

## Month end

1. Add every statement and payout report of the month.
2. **Payments and reports**: choose the days. "Everything is accounted for" means that each incoming bank line has a payment or payout and no payout line in it is unexplained.
3. Also check that **Differences** has nothing to explain.
4. Download both reports, give the reason, and keep the files private.

A later refund changes what an earlier month shows, so keep the file that you signed.

## For the technical contact

- **Switching off:** `RECONCILIATION_MODE=closed`. Receipts, lists and exports stay.
- **A payout agreed with the wrong bank line:** never change rows. The database refuses it. Tell the product lead.
