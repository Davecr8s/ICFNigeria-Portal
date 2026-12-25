# Runbook: interim renewals, January 2027

**Status: proposed. Do not use until the Board approves decision D01.** Covers MIG-05 and prepares for MIG-06.

**The portal is not ready for renewals on 1 January 2027.** It cannot take payments, and its dates, fees and rules are not approved. Until cutover:

- the payment route that the Board approves stays the only one, and the portal keeps `RENEWALS_MODE=closed`;
- every renewal has its own reference;
- one register, kept by named people, is the only record;
- nothing is entered in both places. The register is reconciled and imported once, at cutover.

The blank register, the decision request and a one-page sheet for the two directors are in `docs/january-pack/`. Git ignores them. **Never save a
completed register in this project**: it will hold personal and payment details and belongs in the restricted place the Board chooses.

## Each renewal

| Step | Who                            | Action                                                                                                 |
| ---- | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| 1    | Board                          | Approves the payment route, register keepers, reference format, fee list, stand-ins and storage place  |
| 2    | Membership                     | Checks each member and Global status, takes the next reference and enters the approved tier and amount |
| 3    | Membership                     | Sends official instructions with the amount and reference                                              |
| 4    | Finance                        | Records each payment, checks it on the bank statement and enters who checked it                        |
| 5    | Finance                        | Puts any payment without a clear member or purpose on the Unmatched sheet                              |
| 6    | Finance Director and President | Both approve each matched exception before it counts                                                   |
| 7    | Finance                        | Issues a receipt only when the register says "Ready for receipt"                                       |
| 8    | Finance and Membership         | Agree the Summary totals every week, and keep a dated copy in the restricted place                     |

- If the Global status is unclear, Membership checks it first. Do not send an amount yet.
- A reference is used once. A mistake stays in the register with a note. Nobody deletes a row or uses its number again.
- Part payments, overpayments, exemptions and refunds follow the Board's rules (D07). Until then, record them and refer them; do not decide them in
  the register.
- Reminders are sent by hand to people the register shows as unpaid. Check the register just before sending. Whoever looks after a WhatsApp
  group checks it by hand.

## Cutover, once only

The portal can compare the register now: **Finance**, **Records from before the portal**. Save the Renewals, Payments and Unmatched sheets as CSV, with the title above the headings, and add them in that order. The figures must equal
the Summary sheet. With invented files only, until the Board approves more.

Then open **January register**. Finance types the membership year and asks for approval. The **Finance Director and the Membership Director** both approve, and only then is everything added, together.
The rules are in [decision 26](../decisions/0026-january-register.md). Do not enter January renewals in the portal by hand. The whole move is in the [cutover runbook](cutover.md).

Before you start, check that:

- Finance support adds the sheets, not either director. Whoever adds or checks a sheet, or asks, cannot approve.
- neither director's own renewal is in the register. If one is, another person in the same role must decide (D32).
- the Summary sheet is signed. An approved register cannot be corrected or removed in the portal.

If a sheet, a member or a decision changes after the request, the request ends and nothing is added. Check the sheets again and ask again.

After it is added:

- Each member sees their own January renewal, payments and old receipt number. No new receipt is made.
- Nobody in it gets a portal invoice, reminder or unpaid line for that year.
- Part-paid and unpaid people are listed on the same page. **Nothing bills them or extends their membership by itself.** The directors decide (D02, D03, D07).
- Money without an owner stays on that page. When Finance finds its owner, it is matched from the bank statement in the usual way.
- When the January bank statement is added later, its counted lines show "In the January register" and cannot be matched again. This works only if the bank reference is in the register.

| Step | Who                                      | Action                                                                                                |
| ---- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1    | Both directors                           | Agree the day and hour after which nobody adds to the register, and tell the members' contact people  |
| 2    | Finance                                  | Agrees the register's totals with the bank, and settles or lists every open unmatched payment         |
| 3    | IT                                       | Rehearses the import with invented data on staging. Real data goes only to production                 |
| 4    | IT                                       | After the Board's release approval, imports the final register once. References and receipts are kept |
| 5    | Finance and Membership                   | Compare the number of renewals and the totals in the portal with the register                         |
| 6    | Finance Director and Membership Director | Both sign that they agree. Only then does the old route close and `RENEWALS_MODE` open                |

If the totals differ, stop. Keep the old route open, find the difference and do not import a second time.
