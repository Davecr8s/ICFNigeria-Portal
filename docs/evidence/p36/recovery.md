# Recovery and load rehearsal

Invented people only, on one computer that also ran the database and the visitors. **The times say nothing about a real server.**
The numbers of people are our planning figures. ICF Nigeria has not confirmed them (D20).

## 1. A busy day

- Passed: every payment notice was accepted, also when it came twice
- Passed: 290 renewals gave exactly that many payments, receipts and renewed memberships, although the worker was killed half-way
- Passed: the money recorded equals the dues, to the kobo
- Passed: no page failed for the 50 people who were signed in

| Measured on this computer                           | Value   |
| --------------------------------------------------- | ------- |
| Member records                                      | 1,000   |
| People signed in at the same time                   | 50      |
| Pages opened                                        | 382     |
| Half of the pages took less than                    | 442 ms  |
| 95 of 100 pages took less than                      | 1447 ms |
| Slowest page                                        | 2077 ms |
| 290 renewals sent in                                | 12.7 s  |
| All recorded, with the restart of the worker, after | 16.3 s  |

## 2. The payment provider does not answer

- Passed: notices are still accepted
- Passed: nothing is recorded as paid without the answer of the provider
- Passed: the member can still open their invoices, and no receipt is shown
- Passed: afterwards each payment is recorded once, also those whose notice was lost

Nobody entered anything by hand. The last one was recorded 42.8 s after the provider came back.

## 3. The database does not answer

- Passed: the health address says so
- Passed: the answers tell a visitor nothing about the server
- Passed: the server wrote that it failed, without an address, a name or the values of a query
- Passed: it recovers without a restart

It answered again 0.1 s after the database came back.

## 4. Backup and restore

- Passed: the restored records and rules are identical
- Passed: all private files are back and unchanged
- Passed: a member signs in to the restored portal and sees their receipt

| Measured on this computer          | Value                 |
| ---------------------------------- | --------------------- |
| Records in the database            | 13,417                |
| Size of the backup                 | 1.5 MB, and 200 files |
| Backup                             | 8.8 s                 |
| Restore, until the portal answered | 14.8 s                |

## 5. Back to the previous build

- Passed: the previous build works on the same database, and shows the receipts

It answered 11.2 s after the change.

Every check passed.

**Not shown here:** a real server and its speed, encrypted and scheduled backups in another place, real file storage, a real payment provider, and an alert that reaches a person.
