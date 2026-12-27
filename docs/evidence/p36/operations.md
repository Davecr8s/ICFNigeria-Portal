# Rehearsal of backups, alerts and a change of the secret

Invented people only, on one computer. The commands are the built ones that a server would run. **The times say nothing about a real server**, and no email left this computer.

## 1. An encrypted backup while the portal runs

- Passed: the backup is made and opened again to check it
- Passed: without a period from ICF Nigeria nothing is removed
- Passed: the folder shows no name, address or file name

## 2. The restore

- Passed: the command says that every record, rule and file is identical
- Passed: our own count of the restored database agrees
- Passed: our own check of every file agrees
- Passed: another key is refused
- Passed: a backup with one changed bit is refused
- Passed: a backup without one of its files is refused
- Passed: a database that holds records is never overwritten
- Passed: after these four nothing was written anywhere
- Passed: a program of another environment refuses the restored database
- Passed: a database of staging is refused by the portal, the worker and the migration once it holds an invented account
- Passed: a member signs in to the restored portal and opens their file

| Measured on this computer                        | Value    |
| ------------------------------------------------ | -------- |
| Records, private files                           | 384, 120 |
| Backup, with the check of every part             | 4.3 s    |
| Restore into an empty place, with the comparison | 4.7 s    |
| Until the restored portal answered               | 7.0 s    |

## 3. Alerts

Each fault was caused, then the monitor looked. An alert is an email to an invented address, saved on this computer.

- Passed: all is well: nothing is sent
- Passed: a payment of another amount: Finance is told (notice answered 200, compared after 1.1 s)
- Passed: the next look does not tell it again
- Passed: nothing was recorded as paid
- Passed: the portal is stopped
- Passed: and is back
- Passed: the worker is stopped, and 20 minutes pass: the worker, the work and the email are late
- Passed: the worker is back: all three are over without help
- Passed: invented rows of failed work, a refused email, a notice nobody worked on, an unchecked file and a payment without an answer
- Passed: without a storage service the records are backed up
- Passed: and that backup restores into the same records and rules
- Passed: files that no storage service holds are said, and the records are kept
- Passed: a backup without one of its files is kept and says so
- Passed: and is told
- Passed: without the database the backup fails
- Passed: the database does not answer: it and the many errors are told, and nothing is called over
- Passed: the next backup is good again
- Passed: the database is back: that, the backup, the errors and the file are over
- Passed: 27 hours pass without a backup
- Passed: no alert, and nothing that the commands wrote, holds a name, an address, a reference or a key

| Alert               | Subject of the email                                                |
| ------------------- | ------------------------------------------------------------------- |
| `backup.failed`     | [test] URGENT: The last backup failed or is not whole               |
| `backup.old`        | [test] URGENT: There is no good backup of the last day              |
| `database.silent`   | [test] URGENT: The database does not answer                         |
| `errors.many`       | [test] Soon: The portal wrote unusually many errors                 |
| `files.late`        | [test] Soon: Uploaded files wait too long for their check           |
| `jobs.failed`       | [test] Soon: Background work failed after every retry               |
| `jobs.late`         | [test] URGENT: Background work waits too long                       |
| `mail.failed`       | [test] Soon: Emails could not be sent in the last day               |
| `mail.late`         | [test] URGENT: Emails are late                                      |
| `payments.check`    | [test] Soon: Payments or notices do not match and wait for a person |
| `payments.notices`  | [test] URGENT: Payment notices arrived and were not worked on       |
| `payments.provider` | [test] URGENT: The payment provider does not answer                 |
| `portal.silent`     | [test] URGENT: The portal does not answer                           |
| `worker.silent`     | [test] URGENT: The background worker has stopped                    |

Not caused here: `zoom.failed`, `disk.full`, `certificate.old`. Their rules are tested apart from this rehearsal.

- Passed: those are the only ones left

## 4. A change of the secret

- Passed: a member is signed in
- Passed: while the portal runs it is refused, and nothing changes
- Passed: a weak new secret is refused
- Passed: it is changed
- Passed: the old session is over
- Passed: an officer signs in with the same password and the same app for codes

The portal was away for 3.8 s.

Every check passed.

**Not shown here:** a real server, a backup in another place, the schedule of a host, a real email service, and an alert that reaches a person of ICF Nigeria.
