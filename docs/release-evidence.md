# Evidence index

What each piece of evidence shows, and what it does not. **All of it was made by the developer, with invented data, on one computer. None of it is acceptance.**

## Read first

| Question                                  | Evidence                                                                                                       | It does not show                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Is every requirement and section covered? | [Comparison](release-comparison.md), [traceability](traceability.csv)                                          | That an owner agrees                           |
| Did the tests pass?                       | [UAT register](uat-register.md), [every test](evidence/p36/results.json)                                       | How it works on a server, or for a real person |
| May it be released?                       | [Decision](release-decision.md), checklists of [1A](release-1a-readiness.md) and [1B](release-1b-readiness.md) | An answer of the Board. There is none          |
| May real records move?                    | [Readiness for the move](cutover-readiness.md)                                                                 | Any permission                                 |
| Which decisions were made, and by whom?   | [Decision records](decisions/README.md), [Gate 0 sheet](gate-0.md)                                             | Signatures of ICF Nigeria. None was received   |

## Operation

| Evidence                                               | It shows                                                                                                | It does not show                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| [Recovery](evidence/p36/recovery.md)                   | A busy day, an outage of payments and database, a restore, and the way back to the build before         | Times of a real server                            |
| [Operations](evidence/p36/operations.md)               | An encrypted backup, its restore, each alert, and a change of the secret                                | An alert that reaches a person                    |
| [Migration](evidence/p36/migration.md)                 | A trial, an import, its undo, and the same result again                                                 | Real lists or totals                              |
| [The move](evidence/p36/cutover.md)                    | The whole day, a wrong total, going back, and refused repeats                                           | The real day                                      |
| [A staging copy](evidence/p36/staging.md)              | Its password, its testers, a lost answer of the email service, and draft features refused in production | A real server, address and email account          |
| [Release checks](evidence/p36/ci-steps.md)             | What the checks of a release do                                                                         | A run on the service that would host the code     |
| [Setup and staging](evidence/p39/setup-and-restore.md) | The papers work in an empty folder, also the backup without storage                                     | That another engineer can follow them             |
| [Security and privacy](security-review-p34.md)         | What the developer looked for, found and corrected                                                      | An independent review, or that a law is met       |
| [Accessibility and speed](accessibility-review-p35.md) | Screen sizes, keyboard, contrast and a slow connection                                                  | Real phones, or a person who uses a screen reader |

## Pictures and records of each step

The newest results are in `p36`. The older folders show a page as it was on that day, and may differ from today.

| Folder          | Subject                                                                      |
| --------------- | ---------------------------------------------------------------------------- |
| `evidence/p04`  | Look and components                                                          |
| `evidence/p05`  | Public pages                                                                 |
| `evidence/p06`  | Areas for each role                                                          |
| `evidence/p08`  | Accounts and access                                                          |
| `evidence/p09`  | Files and messages                                                           |
| `evidence/p10`  | Application                                                                  |
| `evidence/p11`  | Review of an application                                                     |
| `evidence/p12`  | Imports                                                                      |
| `evidence/p13`  | Identity and status                                                          |
| `evidence/p14`  | Profile and directory                                                        |
| `evidence/p15`  | Fees, invoices and activation                                                |
| `evidence/p16`  | Renewals                                                                     |
| `evidence/p17`  | Online payment, with a practice provider                                     |
| `evidence/p18`  | Notices of the provider                                                      |
| `evidence/p19`  | Part payments and corrections                                                |
| `evidence/p20`  | Bank transfers                                                               |
| `evidence/p21`  | Receipts and comparison with the bank                                        |
| `evidence/p22`  | Work lists and downloads                                                     |
| `evidence/p23`  | Earlier records                                                              |
| `evidence/p24`  | First rehearsal of 1A, with the January register                             |
| `evidence/p25`  | Migration, recovery and use, before the first go or no-go                    |
| `evidence/p26`  | Events                                                                       |
| `evidence/p27`  | Attendance files and the practice Zoom                                       |
| `evidence/p28`  | Who qualifies                                                                |
| `evidence/p29`  | Certificates                                                                 |
| `evidence/p30`  | One webinar from start to end                                                |
| `evidence/p30a` | Joining, the application form and accounts for existing members              |
| `evidence/p30b` | The sign-in page, Support and the drafts of the terms and the privacy policy |
| `evidence/p31`  | Minutes and decisions                                                        |
| `evidence/p32`  | Handover of an office                                                        |
| `evidence/p33`  | Notices, resources and Board totals                                          |
| `evidence/p35`  | Screen sizes and accessibility                                               |
| `evidence/p36`  | Every case, the rehearsals and the newest results                            |
| `evidence/p39`  | Practice of the papers                                                       |

## What is missing

No signed paper, no result of an owner, no test on staging, no report of an independent reviewer, no contract with a supplier, and no reading of a real file. Each has a place in the [decision](release-decision.md).
