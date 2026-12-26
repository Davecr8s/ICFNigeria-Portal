# Migration rehearsal

Invented files only, on one computer, with throwaway databases. This is not the dry run on staging.

## 1. Backup before anything is imported

Database: 127 tables, 57 rows, 1674 rules.

## 2. Import, then the final update

| File             | Rows | Ready | No change | Duplicate | Conflict | Held | Rejected | What happened                               |
| ---------------- | ---- | ----- | --------- | --------- | -------- | ---- | -------- | ------------------------------------------- |
| master-list      | 7    | 5     | 0         | 0         | 0        | 1    | 1        | member created 5, left out 2                |
| old-forms        | 5    | 2     | 0         | 1         | 1        | 1    | 0        | details added 3, left out 2                 |
| earlier-payments | 12   | 4     | 0         | 1         | 2        | 3    | 2        | payment recorded 5, left out 7              |
| opening-balances | 4    | 3     | 0         | 0         | 0        | 1    | 0        | balance recorded 3, left out 1              |
| later-payments   | 5    | 2     | 2         | 0         | 1        | 0    | 0        | payment recorded 2, no change 2, left out 1 |

| File             | Stated by the source              | Read                              | Before                                             | Added                                              | After                                                               | Stays out        |
| ---------------- | --------------------------------- | --------------------------------- | -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------- | ---------------- |
| earlier-payments | NGN 55000.50 (10), USD 100.00 (1) | NGN 55000.50 (10), USD 100.00 (1) | none                                               | NGN 10000.00 (1), NGN 25000.50 (3), USD 100.00 (1) | NGN 10000.00 (1), NGN 25000.50 (3), USD 100.00 (1)                  | NGN 20000.00 (6) |
| opening-balances | NGN 2500.00 (3)                   | NGN 2500.00 (3)                   | none                                               | NGN 2500.00 (3)                                    | NGN 2500.00 (3)                                                     | none             |
| later-payments   | NGN 41500.00 (5)                  | NGN 41500.00 (5)                  | NGN 10000.00 (1), NGN 25000.50 (3), USD 100.00 (1) | NGN 5000.00 (1), NGN 8000.00 (1)                   | NGN 10000.00 (1), NGN 30000.50 (4), USD 100.00 (1), NGN 8000.00 (1) | NGN 6500.00 (1)  |

Amounts are followed by the number of rows. Before, Added and After have one amount for each year and currency.

- Passed: the payments held at the end equal the total worked out by hand
- Passed: no live payment, receipt, invoice or membership was made

## 3. The same rows again

- Passed: the same file is refused
- Passed: the same rows in another file add nothing

## 4. The January register: compared, approved by two directors, added once

- Passed: its totals equal those worked out by hand: due, counted, outstanding, not counted, open, receipts
- Passed: one approval adds nothing
- Passed: the second approval adds the renewals of known people, their counted payments and the open transfer
- Passed: the same register is refused a second time

## 5. Rollback and recovery

- Passed: the backup restores to exactly what was there before
- Passed: a backup taken afterwards restores in full
- Passed: every source file is in the copy and unchanged
- Passed: the whole import, run again after the rollback, gives identical results and fingerprints

The restore took 2.9 seconds. That says nothing about a real server or real amounts of data.

Every check passed.
