# 14. Importing the Master List and ICF Global reports

Status: accepted for invented data. File formats wait for D04, Chapter IDs for D06, and roles for D15
Date: 24 December 2026
Type: policy and architecture
Answers: MEM-07, MEM-08 and the import parts of MEM-05, MEM-06, MEM-09 and MIG-03. Builds on decisions 9 to 13
Decided by: product lead on 24 December 2026, by approving the P12 plan. D04, D06 and D15 still belong to ICF Nigeria

**Decision, who does what:**

- Membership support or the Membership Director adds a file, matches its columns and may leave a row out.
- Only the Membership Director decides who a row is, approves the import and downloads its log. Each needs a reason, and the approval and
  the download also need a recent password and code.
- Nobody approves a file they added, or changes their own record through one. The database refuses the first as well.

**Decision, the steps:** a CSV file is added with its source, version and date. A person matches its columns. A background check sorts every row
in a holding area. The Director reviews and approves. Until then no member record changes.

| Result             | Meaning                                                   | On approval                                   |
| ------------------ | --------------------------------------------------------- | --------------------------------------------- |
| Ready              | A new person with a Chapter ID, or a plain Global finding | Applied, unless someone leaves it out         |
| No change          | We already hold this, or something newer                  | Nothing                                       |
| Possible duplicate | A name, email or claimed ID suggests someone              | Left out, unless the Director decides         |
| Conflict           | Disagrees with our record                                 | Left out. A name in a report may be confirmed |
| Held               | No Chapter ID, or nobody known has this Global ID         | Left out                                      |
| Rejected           | Damaged, repeated or not valid                            | Left out                                      |

**Decision, matching:** only an exact Chapter ID or a verified ICF Global ID matches a person. Anything else is a suggestion with its reasons:

- **High:** a verified Global ID, or the name together with an email or a claimed ID.
- **Medium:** an email or a claimed ID without the name.
- **Low:** the name alone.

**Decision, what an import may write:**

- Master List: a new **Pending** record with the Chapter ID exactly as written, or a Chapter ID for a known person who has none. It never creates
  an ID, and never changes an existing name, email or ID. A Global ID or credential in the list is kept as a claim.
- Global report: a dated finding of Valid, Expired or Unclear, and a verified Global ID after the Director's decision. It never changes Chapter
  membership or billing, and never creates a member. An older report never replaces a newer finding.
- A status word in the Master List is shown to the reviewer and not applied, because D03 and D28 are open.

**Decision, safety:**

- Files are UTF-8 CSV only, up to 5 MB, 5,000 rows and 60 columns. Columns that nobody chose are not copied. Cells that start like a
  formula are refused, and anything downloaded is made harmless to spreadsheets. Numbers that a spreadsheet has shortened are refused.
- The order of day and month is chosen by a person, never guessed.
- The same file cannot be open or committed twice. The same rows in a different file give No change.
- An approval works all at once or not at all. It sorts every row again first, and stops if a member record has changed since the check.
- `IMPORTS_MODE` is closed unless set. **Production refuses to commit a Master List until the authorised migration (P38).**

**Why:** the Master List is known to be incomplete, and a wrong merge is much harder to undo than a row that waits. A dated finding beside the
Chapter record keeps the two memberships apart.

**Consequences:**

- "No current Chapter membership recorded" is not proof of an unpaid due. Amounts need invoices (P15).
- Two existing member records cannot be joined yet (P13), and earlier payments are not imported (P23).
- A commit cannot be undone in the portal. A wrong row needs a reviewed correction.
- The holding area contains personal data and has no deletion date until D21. A cancelled import loses its file but keeps its rows.
- Update the app and the worker together. **To go back to P11, first finish or cancel every import, close imports and wait until no job is
  queued.** Then redeploy the previous build and leave the new tables.
- When D04 arrives, compare the real headings, statuses and date order with `import-rows.ts` before any real file is added.
