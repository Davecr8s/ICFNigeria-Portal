# Existing records: sources, fields and rules

For MIG-01 to MIG-03. **No real file has been seen.** Every heading below is a guess until samples arrive (D04, D09). Decisions: [14](decisions/0014-imports.md) and
[25](decisions/0025-earlier-records.md). Steps of the move: [cutover runbook](runbooks/cutover.md). What is confirmed for it: [cutover readiness](cutover-readiness.md).

## Sources

| Source                 | Proposed owner      | Holds                                                   | Known gaps                                                                        | State                                 |
| ---------------------- | ------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------- |
| Chapter Master List    | Membership Director | Members and Chapter IDs                                 | Incomplete. Which copy counts is not decided (D04)                                | Sample needed                         |
| Old membership forms   | Membership Director | Contact details and credentials                         | Headshots, birthdays, LinkedIn, niche, credentials, emails and places are missing | Sample needed. Keeper unknown         |
| ICF Global reports     | Membership Director | Global ID, name and end date                            | Format and frequency unknown (D04)                                                | Sample needed                         |
| Payment history        | Finance Director    | Payments and receipts already issued                    | How far back it goes, and who can confirm it, are unknown (D09)                   | Sample needed                         |
| Opening balances       | Finance Director    | What each member owes on one day                        | It is not known whether such a list exists                                        | Finance to say who prepares it        |
| January register, 2027 | Both directors      | Renewals, payments and transfers nobody has claimed yet | Not approved yet (D01)                                                            | Our own blank form, so headings known |

Real files stay in the restricted place ICF Nigeria chooses. Never put one in this project, a chat, an email or a prompt.

## Fields

**R** is required by the portal to read a row. Which profile fields a member must complete is D05.

| Field             | Master List | Old forms | Global report | Payments | Balances | Where it goes                                                           |
| ----------------- | ----------- | --------- | ------------- | -------- | -------- | ----------------------------------------------------------------------- |
| Chapter ID        | R           | Yes       |               | Yes      | Yes      | Member record, exactly as written                                       |
| Full name         | R           | R         | R             | Yes      | Yes      | A new member record. Otherwise only compared                            |
| Email             | Yes         | Yes       | Yes           | Yes      | Yes      | Empty contact email. Otherwise only compared                            |
| ICF Global ID     | Yes         | Yes       | R             | Yes      | Yes      | A claim. Verified only from a Global report, by the Membership Director |
| ICF credential    | Yes         | Yes       |               |          |          | A claim                                                                 |
| Phone             |             | Yes       |               |          |          | Empty phone                                                             |
| Status            | Yes         |           | Yes           |          |          | Shown to the reviewer. A Chapter status is never applied (D03, D28)     |
| End date          |             |           | Yes           |          |          | A dated Global finding                                                  |
| Payment reference |             |           |               | R        |          | Earlier payment. Stops it coming in twice                               |
| Date paid         |             |           |               | R        |          | Earlier payment                                                         |
| Amount            |             |           |               | R        | R        | Earlier payment or opening balance                                      |
| Currency          |             |           |               | Yes      | Yes      | The column, or one currency that a person states for the whole file     |
| Receipt number    |             |           |               | Yes      |          | Kept as written. No new receipt is made                                 |
| Payer, purpose    |             |           |               | Yes      |          | Earlier payment                                                         |

Not imported from old forms: birthday, headshot, LinkedIn, coaching niche, location and private notes. Members add what they want to share themselves, on their own profile page
(MEM-18). No missing value is filled in for them.

A payment or balance needs a Chapter ID, or a decision by the Membership Director about who the person is.

The headings of the January register are in `docs/january-pack/`. Save each sheet as CSV, leaving the title above the headings as it is.

## What each result means

Every row gets exactly one result with its reasons, and the results always add up to the rows in the file.

| Result             | For money                                                                                                           | What to do                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Ready              | Known person, clear date and amount                                                                                 | Check, then approve                                               |
| No change          | This exact record is already held                                                                                   | Nothing                                                           |
| Possible duplicate | No Chapter ID, but somebody may fit                                                                                 | Membership decides who it is                                      |
| Conflict           | Same reference with other facts, details that point to someone else, or two equal payments of one person on one day | Find out which source is right. Correct the source                |
| Held               | No amount, date or known person                                                                                     | Look for the evidence, then send a corrected file. Never estimate |
| Rejected           | A date or amount that cannot be read, a repeated reference, or a damaged row                                        | Correct it at the source, then send a corrected file              |

The Finance Director downloads the log as the exception register. It has rows, results, reasons and totals by year, but no names.

## Checking it all

`npm run rehearse:migration -- <report file>` runs everything on throwaway local databases with invented files: backup, import, final update, the same rows again, the January register with its two approvals, rollback and recovery. It needs the
PostgreSQL 17 tools, found through `PG_BIN` or the standard Windows folder. It refuses a server that is not on this computer and removes only the databases it made. The last report is
[here](evidence/p24/rehearsal.md).

After a restore, PostgreSQL writes some rules with fewer brackets. The comparison ignores brackets and spaces in rules, and nothing else.

## Adding the January register

All three sheets go in together, after the Finance Director and the Membership Director both approve: [decision 26](decisions/0026-january-register.md) and
[interim renewals](runbooks/interim-renewals.md). The other kinds of file are approved one at a time.

## Still needed from ICF Nigeria

1. Anonymised samples of the first four sources, prepared with the guide in `docs/migration-pack/`.
2. D04: which Master List counts. D05: required fields. D06: Chapter IDs for people without one. D21: a privacy lead, before anything real is shared.
3. Finance: how far back payments go, who confirms opening balances and on which day, and when the financial year starts.
