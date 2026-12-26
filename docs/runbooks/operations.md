# Runbook: running the portal

**Status: DRAFT. Not published.** The contacts are not confirmed (D20), and there is no server yet (D17). Do not send this to members or officers. The steps were practised on
one development computer with invented data: see the [recovery rehearsal](../evidence/p36/recovery.md).

## Contacts

Fill this in only from a written decision. **Never guess a name, number or hour.** Keep personal numbers outside this project.

| Role                               | Name          | How to reach  |
| ---------------------------------- | ------------- | ------------- |
| First contact for an incident      | Not confirmed | Not confirmed |
| Stand-in for the first contact     | Not confirmed | Not confirmed |
| Technical support                  | Not confirmed | Not confirmed |
| Host and database                  | Not confirmed | Not confirmed |
| Payment provider                   | Not confirmed | Not confirmed |
| Privacy lead (D21)                 | Not confirmed | Not confirmed |
| Who may stop the portal or go back | Not confirmed | Not confirmed |
| Address for members who need help  | Not confirmed | Not confirmed |

Hours of support, longest acceptable downtime and longest acceptable loss of data: not confirmed.

## Every day

| Look at                                          | Good                               | If not                                                                       |
| ------------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------- |
| `/api/health`                                    | Says `ok` twice                    | "The portal does not answer", below                                          |
| **Background jobs** (IT)                         | Nothing failed, nothing waits long | [Failed jobs](failed-jobs.md)                                                |
| **Payment notices**, "Needs checking" (Finance)  | Empty                              | [Payment notices](payment-notices.md)                                        |
| **Money to check** and **Differences** (Finance) | Nothing older than a few days      | [Corrections](corrections.md), [reconciliation](reconciliation.md)           |
| Last backup                                      | Finished last night                | Run it again today: [backups](backups.md). Two missed nights are an incident |
| Alerts                                           | None open                          | Each says what to do first and who does it                                   |

Every month: restore one backup to an empty place and compare it. A backup that was never restored is not a backup.

## An incident

1. **Write down** the time, what was seen and who reported it. Do not copy personal details into the note.
2. **Tell the first contact.** Money, another person's details, or access by a stranger: at once, at any hour.
3. **Limit the harm.** Remove a person's access in **Staff access**: every browser of theirs is signed out. Close one feature by its setting and restart: `PAYMENTS_MODE=disabled`,
   `APPLICATIONS_MODE=closed`, `IMPORTS_MODE=closed`. If you are not sure what is exposed, stop the portal.
4. **Keep the evidence.** Do not delete logs, records or the audit history. Take a backup before any repair.
5. **Personal data involved?** Tell the privacy lead. Only they decide whom to inform, and when. **At once, also at a weekend:** the law gives 72 hours to tell the Commission, from the moment we know. Write the breach in the record of breaches. See [privacy](../privacy.md).
6. **Repair,** check with a second person, and only then open again.
7. **Afterwards,** write what happened, why, and what will prevent it. Add a test if a fault was in the portal.

| Kind     | Example                                                                  | Who is told                                            |
| -------- | ------------------------------------------------------------------------ | ------------------------------------------------------ |
| Critical | Wrong money, someone sees another person's details, a stolen staff login | First contact and privacy lead at once, then the Board |
| Serious  | Nobody can sign in or pay                                                | First contact                                          |
| Normal   | One page or one person has a problem                                     | Technical support                                      |

## The portal does not answer

1. Open `/api/health`. No answer: the portal or the server in front of it has stopped. `503`: the portal runs and the database does not answer.
2. No answer: restart the portal, then look at the last lines of its log.
3. `503`: check the database at the host. The portal and the worker recover by themselves once it is back. Do not restart them first.
4. Still down after a new release: go back, as below.

## The payment provider is down

1. Look at the provider's own status page. Do not change anything in the portal.
2. Nothing is marked as paid without the provider's answer. People see "In progress". **Tell them not to pay again.**
3. Do not enter payments by hand. The worker asks again each minute, and payments whose notice was lost are found too.
4. A long outage: set `PAYMENTS_MODE=disabled` and restart the portal **and** the worker, so that nobody starts a new payment. Members then use the route that Finance announces.
5. When it is back: open again, wait ten minutes, then look at **Payment notices**, "Needs checking".

## Restore a backup

Restoring loses everything after the backup. If members have used the portal since, ask the person who may decide first, and correct single records if you can.

1. Stop the portal and the worker. Tell the contacts.
2. Keep a copy of the present database and files, even if they are damaged.
3. Restore into a **new**, empty database and folder with the command in [backups](backups.md). It never writes over anything.
4. It compares every record, rule and file by itself. Both answers must be `yes`.
5. Point `DATABASE_URL` at the new database and the portal at the new files. Start the portal, then the worker. Check `/api/health`.
6. Sign in as one test person. Open a receipt and a file.
7. Payments made after the backup: Finance compares the provider's list with **Online payments**, and does not enter any by hand before two people agree how.
8. Write down how long it took and what was lost.

## Go back to the previous build

1. Say who decided it and why.
2. Take a backup.
3. Put the previous build in place for the portal **and** the worker, and restart both. The database stays as it is: each change keeps the previous build working.
4. Check `/api/health`, sign in, and open one page of each area.
5. If records were damaged, going back does not repair them. See "Restore a backup".

**Alerts right after a start:** wait two minutes. The worker marks itself once a minute, so an earlier look says that it has stopped.

An import that was approved is undone only as the [cutover runbook](cutover.md) says.
