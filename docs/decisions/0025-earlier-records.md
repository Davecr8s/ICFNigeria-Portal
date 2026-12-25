# 25. Records from before the portal

Status: accepted for invented data. The row about the January register is replaced by [decision 26](0026-january-register.md). File formats wait for D04 and D09, required fields for D05, Chapter IDs for D06, and real data for D21
Date: 25 December 2026
Type: policy and architecture
Answers: MIG-01 to MIG-03 and the import part of MEM-18, and prepares MIG-04 and MIG-06. Builds on decisions 9, 11, 14, 15 and 23
Decided by: product lead on 25 December 2026, by approving the P23 plan. The Finance Director and Membership Director still have to confirm the rules for their own records

**Decision, what can be added:** decision 14 covers the Master List and ICF Global reports. Now also:

| File             | Writes                                                              | Never                                                       |
| ---------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- |
| Old forms        | Empty details of a member we already know                           | Changes a filled detail, or creates a member                |
| Earlier payments | An earlier payment, with its old reference and receipt number       | A payment, receipt, invoice or membership of the portal     |
| Opening balances | What a member owed, or had in credit, on one day                    | An invoice                                                  |
| January register | Nothing. Its three sheets are compared and their totals worked out. | Anything, until P24. The database refuses to commit one too |

**Decision, earlier money stands apart.** The portal did not confirm it with a provider or a bank line. It is shown to the Finance Director beside the account, under "Before the portal", and is in no
total, dashboard or payment list. Members do not see it yet.

**Decision, who does what:**

- Finance support or the Finance Director adds a file of money, matches its columns and explains a difference. Only a Finance Director who did not add it approves it.
- Membership says who a person in it is, and sees no amounts. The file itself opens only for the Finance Director.
- Nobody approves a file with their own earlier record in it.

**Decision, exact money:** whoever adds a file types what the source itself says it holds: rows and total, for each currency. The portal shows what it read, will add, already holds and leaves out. If
anything differs or stays out, someone must explain why. Another decision about a row needs a new explanation. At approval everything is worked out again, and what was held plus
what was added must equal what is held afterwards, by calendar year and currency, or nothing is saved.

**Decision, nothing is guessed:** a row without an amount or date is held, and stays out. The order of day and month, the currency and the meaning of a balance without a minus sign are chosen by a person. Rows that repeat a reference are rejected. Two equal payments of one person on one day are a conflict, and stay out.

**Decision, repeatable:** every check keeps the SHA-256 of the file and a fingerprint of all its results. The same file gives the same fingerprint while the records it is compared with are unchanged. Rows already held
add nothing.

**Decision, real data:** `HISTORY_MODE` is closed unless set, and production refuses to start with it open. P38 needs a new decision to change that.

**Why:** a wrong payment in the live ledger could activate someone or hide a debt. Kept apart, an error in old books cannot do either.

**Consequences:**

- With one Finance Director, support must add every file. Otherwise nobody can approve it.
- An earlier record cannot be corrected or removed in the portal. Before approval, leave a doubtful row out.
- Periods are calendar years. If ICF Nigeria's year differs, the totals must follow it before the real dry run.
- Two real, equal payments on one day stay out until this rule gets an exception.
- Opening balances do not create a debt to collect. Whether and how they do is a Finance decision.
- The holding area and these files contain personal data and have no deletion date until D21.
- Update the app and worker together. **To go back to P22:** finish or cancel every open import of the new kinds, set `HISTORY_MODE=closed`, wait until no job is queued, and redeploy the previous build. The
  new tables stay, unused.
