# Guides

> **DRAFT.** ICF Nigeria has not approved most of the rules in these guides, and no owner has tried them yet. Do not send them to members or officers as final. "D07" and similar numbers name an open question in the [list of decisions](../requirements.md#5-decisions-needed).

One guide for each kind of reader. Each starts with the pages that the reader can open, then the usual tasks, then what to do when the portal says no.

| Guide                           | For                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| [Member quick start](member.md) | Applicants and members                                                                     |
| [Membership](membership.md)     | Membership Director, Membership support                                                    |
| [Finance](finance.md)           | Finance Director, Finance support                                                          |
| [Education](education.md)       | Education Director, Education team                                                         |
| [Secretary](secretary.md)       | Secretary                                                                                  |
| [President](president.md)       | President                                                                                  |
| [Board](board.md)               | Vice President, Board members                                                              |
| [Super admin](super-admin.md)   | Super admin (IT). Work on the server is in the [technical handover](../handover/README.md) |

The rules and the unusual cases are in the runbooks, each in one place:

| Subject                                  | Runbook                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| Checking applicants and member records   | [Verification](../runbooks/verification.md)                                                  |
| Fees, invoices, renewals, receipts       | [Dues and receipts](../runbooks/dues-and-receipts.md)                                        |
| Bank transfers and matching              | [Bank transfers](../runbooks/bank-transfers.md)                                              |
| Refunds and money that does not fit      | [Corrections](../runbooks/corrections.md), [payment notices](../runbooks/payment-notices.md) |
| Payouts, differences, month end, exports | [Reconciliation](../runbooks/reconciliation.md)                                              |
| Attendance from Zoom or a file           | [Attendance](../runbooks/attendance.md)                                                      |
| Certificates                             | [Certificates](../runbooks/certificates.md)                                                  |
| Minutes and decisions                    | [Minutes](../runbooks/minutes.md)                                                            |
| Access and leadership change             | [Staff access and handover](../runbooks/staff-access.md)                                     |
| January 2027 without the portal          | [Interim renewals](../runbooks/interim-renewals.md)                                          |
| Help, and who takes a problem further    | [Support](../runbooks/support.md)                                                            |

## For whoever changes these guides

- **Bold** in the guides means words on the screen, exactly as they stand there. A test compares them with the portal, so a renamed button fails the test until the guide is corrected.
- The test also compares each "Your pages" table with what the role can really open.
- Take the pictures again after a change of a page: `npm run build`, then `npm run guides:pictures`. They show invented people on this computer. The command can take them from staging too: see the top of `scripts/guide-pictures.ts`.
- Write each rule once, in its runbook, and link to it.
