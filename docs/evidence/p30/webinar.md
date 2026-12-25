# One webinar from start to end, with invented people

Run on 25 December 2026 on the development computer. Repeat it with `node scripts/test.mjs --project integration webinar`.

**This is not the staging run.** There is no staging yet, and the portal refuses to open attendance and certificates there until D11, D13 and D22 are answered. UAT-E2E-09 stays "Not run".

The rule was called "TEST RULE: 45 minutes, invented". Nobody at ICF Nigeria approved it.

## What happened

1. Education drafted a webinar of 90 minutes and the Membership Director approved it.
2. Seven members and one person without a membership took a place. One member asked twice and kept one place. One gave the place up.
3. The time passed. The test moved the date in the test database, because the portal does not let anyone move a published event into the past. It is the only step a real webinar would not have.
4. Education added a report of 11 rows. The portal matched 6 by address. Education answered 5.
5. Education asked for one exception and sent the list. It was returned, sent again and approved.
6. Five certificates were issued. One was corrected and one withdrawn, each after an approval.

| Person | What the report held                            | Result                                       |
| ------ | ----------------------------------------------- | -------------------------------------------- |
| Ada    | Two joins that overlap, and a row twice: 60 min | Qualifies. Certificate corrected, then valid |
| Bayo   | No membership. 30 min late, stayed 60 min       | Qualifies. Certificate valid                 |
| Chika  | Nothing                                         | No attendance found                          |
| Dayo   | Another email address, 90 min                   | Qualifies after an answer. Certificate valid |
| Efe    | Gave up the place                               | In no rate                                   |
| Femi   | 20 min                                          | Too short                                    |
| Gozi   | 44 min                                          | Approved exception. Certificate valid        |
| Halima | 90 min                                          | Qualifies. Certificate withdrawn             |
| Ife    | Never registered, joined twice                  | Counted apart, as one person                 |
| None   | A recorder                                      | Not a person                                 |

## Totals

"By hand" was worked out from the table above. "Tables" was counted with separate SQL that uses no code of the reports.

| Figure                          | By hand | Tables | Report        |
| ------------------------------- | ------- | ------ | ------------- |
| Places held                     | 7       | 7      | 7             |
| Places given up                 | 1       | 1      | 1             |
| Attended                        | 6       | 6      | 6             |
| Attendance rate                 | 6 of 7  | 6 of 7 | 85.7%, 6 of 7 |
| Qualify, with the exception     | 5       | 5      | 5             |
| Qualifying rate                 | 5 of 6  | 5 of 6 | 83.3%, 5 of 6 |
| Valid certificates              | 4       | 4      | 4             |
| Certificate completion          | 4 of 5  | 4 of 5 | 80%, 4 of 5   |
| Corrected certificates          | 1       | 1      | 1             |
| Withdrawn certificates          | 1       | 1      | 1             |
| People who came without a place | 1       | 1      | 1             |

The Board's totals, the measures and both files gave the same numbers. Another event with an open row, and a cancelled one, were added to the month. They changed no rate.

The time to issue agreed with the tables too. The number itself means nothing here, because the date of the event was moved.

## What this does not show about the real Zoom account

| Not checked                                                   | Who can show it                           |
| ------------------------------------------------------------- | ----------------------------------------- |
| The plan, who owns the account, and meetings or webinars      | ICF Nigeria (D13)                         |
| The headings, dates and time zone of a real attendance report | One real file with names replaced (D13)   |
| Whether real reports carry an email address for guests        | The same file. Without it, more by hand   |
| Whether Zoom or the portal sends the joining email            | A practice session in the account (D13)   |
| The real rule, certificate words, signature and approver      | ICF Nigeria (D11, D22)                    |
| Emails that arrive                                            | An email provider and a staging portal    |
| Whether the definitions are what Education needs              | The Education Director, who has to review |
