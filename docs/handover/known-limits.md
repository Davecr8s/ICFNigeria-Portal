# Known limits and open matters

As of 27 December 2026. Work through it at each release. A line leaves this page only with evidence.

## What the portal cannot do yet

| No.  | Limit                                                                                       | What it means                                                                                                                                                                                                                   | Who can end it                               |
| ---- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| L-01 | No server, address or hosted copy of the code                                               | Nobody but the developer can use it. A fault of one computer could lose the private papers                                                                                                                                      | Board (D17)                                  |
| L-02 | No email service is in use                                                                  | The connection to Resend is built for staging and was tried with a pretend service only. No account exists, so **nobody can sign in on a server yet**. Production refuses it until D18                                          | Product lead (account for staging), IT (D18) |
| L-03 | No storage or virus scanner is connected                                                    | A server refuses every upload. The backup does not cover a storage service yet                                                                                                                                                  | IT (D19), then a build                       |
| L-04 | Paystack is not connected                                                                   | Online payment works with a practice provider only                                                                                                                                                                              | Finance (D09), then a build                  |
| L-05 | Zoom is not connected                                                                       | Attendance comes from a file. A real file was never seen                                                                                                                                                                        | Education (D13)                              |
| L-06 | No format for the Chapter ID                                                                | A new person cannot become active, also when they have paid                                                                                                                                                                     | Membership (D06)                             |
| L-07 | Real records are refused by the code in production                                          | The move needs an approved change of its own                                                                                                                                                                                    | Board, then a build                          |
| L-08 | On staging nobody can pay, and nothing works that needs a file                              | An application stops at the invoice, and no membership becomes active there. Imports, bank files, attendance, certificates and minutes stay shut: see [settings](settings.md)                                                   | IT (D19), Finance (D09)                      |
| L-09 | **A member who loses the phone and the backup codes stays locked out**                      | The sign-in page sends them to Membership, who cannot reset it in the portal. The reset with two approvals covers staff and Board accounts only. The product lead decided on 26 December 2026 that nothing else changes for now | Product lead                                 |
| L-10 | No list of support questions                                                                | The Support page sends each question to a mailbox by email. The portal cannot count what is still open (OPS-10)                                                                                                                 | Board (D20)                                  |
| L-11 | The privacy policy and the terms are drafts, and nothing is ever deleted by age             | No real person may be asked for data. Production shows neither draft                                                                                                                                                            | Privacy lead (D21)                           |
| L-12 | One person of each kind can block work: a director who prepared something cannot approve it | Absence stops money: no stand-in is agreed for transfers, refunds and fees                                                                                                                                                      | Board (D08)                                  |
| L-13 | A backup on a server holds the records only                                                 | No storage service is connected, and without one a server accepts no files. When one is chosen, its files must be added to the backup and practised. The command that stopped before (DEF-39-02) is corrected                   | IT (D19), then a build                       |
| L-14 | Existing members can ask for an account only on this computer                               | Requests are open while invitations are, and a server refuses both until the totals of the move are signed                                                                                                                      | Both directors (D16)                         |
| L-15 | No support address is named                                                                 | The form on the Support page stays closed on every server until `SUPPORT_EMAIL` is set. The help answers work                                                                                                                   | Board (D20)                                  |
| L-16 | No mailbox for enquiries is named                                                           | The form on the Contact page of the website stays closed on every server until `CONTACT_EMAIL` is set. The page then shows the public email address                                                                             | Board (D20)                                  |
| L-17 | The shop cannot sell                                                                        | A visitor can fill a cart in their own browser. There is no order, stock, delivery or payment                                                                                                                                   | Product lead, with the access to Paystack    |

## Not proven

| No.  | What                                                                               | How it can be proven                                          |
| ---- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| N-01 | Any work on a real server: speed, encryption, schedule, alerts that reach a person | [Staging from nothing](staging.md), then the rehearsals there |
| N-02 | That another engineer can do it with these papers                                  | They do it alone, and write down where they had to ask        |
| N-03 | That officers can do their tasks with the guides                                   | [Training](../training/README.md), with a signature           |
| N-04 | Real phones, a screen reader used by a person, Firefox                             | [Script](../accessibility-script.md)                          |
| N-05 | The checks of the hosted project (CI)                                              | The first approved push                                       |
| N-06 | An independent view of security and privacy                                        | The reviewer of D16, and an attack from outside               |
| N-07 | Real files of the bank, the payment provider, ICF Global and the Master List       | Samples without real names (D04, D09)                         |

## Open defects and accepted risks

- Defect DEF-39-01, major: a member can stay locked out (L-09).
- Defect DEF-39-03, minor: on "Minutes and decisions" the button breaks the word "Download" over two lines. Seen in a picture of the Board guide.
- Defect DEF-35-15, minor: a few buttons in phone lists sit on the left. In the [UAT register](../uat-register.md).
- Six risks accepted for now, P34-R1 to P34-R6, wait for the independent reviewer: [security review](../security-review-p34.md). The first: whoever knows an officer's address can keep that account blocked.
- Four older database changes need a second person's look before a server runs them: 0017, 0022, 0023 and 0024, with the reasons in `db/reviewed-migrations.json`.
- The number of tests that wait for the job queue grows, so a slow computer can make one run out of time. Run it again alone before you look for a fault.

## Decisions that ICF Nigeria still owes

All of them are in the [requirements register](../requirements.md#5-decisions-needed). In this order they hold up the most:

1. **D01, before 1 January 2027:** how members renew without the portal. Until it is made there is no approved route at all.
2. D17: the host, the address and who owns them. Nothing can be shown to anybody before that.
3. D16 and D20: who signs, who is called at night, who keeps the backup key.
4. D02, D03 and D06: fees, dates and the Chapter ID.
5. D21: the privacy lead.
6. D18, D19 and D09: email, storage, scanning and Paystack.
7. D05, D07, D08, D11 to D15, D22 to D25 and D27 to D33: the rules of each department.
8. D04, D10 and D26: samples of the lists, and what was said but not yet written.
