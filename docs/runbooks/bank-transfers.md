# Runbook: bank transfers

For Finance support, the Finance Director and the President. **The rules are a draft until D08 and D27.** Three different people are needed: one prepares, two approve.

## Adding a statement

1. Save the statement as CSV with this first row: `Date, Description, Reference, Money in, Money out`. Include every line, also money that went out.
2. **Finance**, **Bank statements**: send the file, wait for the check, and reload the page.
3. Enter the account name, the days and both balances. Use the same account name each time, and never the account number.
4. Look at the table below: it shows how many lines were added and how many were known.

The last day is yesterday at the latest. Overlapping days are fine.

| The portal says                              | What to do                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A row is not clear                           | Correct that row in the file from the bank's own statement, and send it again                     |
| The lines do not lead to the closing balance | A line is missing or a balance is wrong. Never change an amount to make it fit                    |
| A day differs from an earlier statement      | Compare both files with the bank. One of them is wrong. Ask the technical contact before going on |
| The same file, or nothing new                | Throw the file away. Everything is there already                                                  |

## Saying whose money it is

1. Add the slip, letter or bank advice under **Evidence**. It gets a number.
2. Open the transfer under **Bank transfers**, find the invoices and add them.
3. Enter each share. Together with any credit they must equal the transfer exactly.
4. Say who paid, choose the evidence, and explain how it shows this. A similar name alone is not enough.

**If nobody knows whose money it is, leave it unallocated.** Ask the bank or the likely payer. Never guess.

- "Belongs to an online payment": follow it under **Online payments**. Do not match it.
- "Looks like the same money": ask the bank whether money arrived twice before you answer.
- A payout of the payment provider: the Finance Director marks it, and can undo that.

## Approving

Open **Transfer approvals**. Compare the bank's line, the evidence and every share for yourself. The second approval records the payment at once.

- Send it back, with a reason, when anything is unclear. Both approvals are then needed again.
- "A payment is on its way": the member started to pay online. Try again once that is settled, usually within the hour.
- "Out of date": an invoice changed, for example because it was paid online. Nothing was recorded. Finance looks again.

## A match that was wrong

Nothing is edited. Finance asks for a **Reversal** of the whole payment, or a refund: see the [corrections runbook](corrections.md).

## For the technical contact

- **Switching off:** `TRANSFERS_MODE=closed` stops new statements, evidence, proposals and approvals. What waits stays as it is.
- **One line without a match, or a wrong statement:** never change or delete rows. The database refuses it. Tell the product lead.
