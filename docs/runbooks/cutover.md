# Runbook: moving existing records to the portal

**Status: proposed. Nothing here may be done with real data** until the Board or its delegate approves the release (P38). Covers MIG-04 and prepares MIG-06. Dates,
names, batch sizes and time limits marked "to agree" belong to ICF Nigeria.

For what each file holds, see [existing records](../migration.md). For January payments, see [interim renewals](interim-renewals.md).

## Before the day

All of these must be true. One "no" means wait.

- [ ] The dry run on staging used approved anonymised files, and both directors signed its results.
- [ ] Every difference in money is explained in writing, and accepted by the Finance Director.
- [ ] A backup of the production database and its files was restored somewhere else, and checked (OPS-03).
- [ ] The privacy lead is named, and agreed the notice and how long files are kept (D21).
- [ ] The owners filled in and signed the checklist in `docs/migration-pack/`.
- [ ] A new decision record opens `HISTORY_MODE` and the Master List in production, for this move only.
- [ ] At least two people who may approve each kind of file are available, or support adds every file.

## Final update window

Length and start: to agree.

| Step | Who                 | Action                                                                                        |
| ---- | ------------------- | --------------------------------------------------------------------------------------------- |
| 1    | Both directors      | Announce the hour after which nobody changes the old lists                                    |
| 2    | IT                  | Make the old system read-only, and test it: try to change one record and see it refused       |
| 3    | Source owners       | Export each source once. Note its rows and totals **from the source**, not from the export    |
| 4    | IT                  | Back up the database and files. Write down the time and fingerprint                           |
| 5    | Membership          | Master List, then old forms, then the ICF Global report: check, decide and approve each one   |
| 6    | Finance             | Earlier payments, then opening balances: check, explain and approve each one                  |
| 7    | Finance, Membership | The January register, all three sheets at once: see [interim renewals](interim-renewals.md)   |
| 8    | Both directors      | Compare rows and totals with step 3. Open records of their own choice too. How many: to agree |
| 9    | Both directors      | Sign the reconciliation. Only then do invitations start                                       |

The files imported earlier can be sent again in full. Rows already held give No change, so only the new ones are added. A row that was changed in the source shows as a
Conflict: settle it by hand.

## When to stop

Stop, and do not approve anything more, if:

- the rows or totals of a source differ and nobody can say why;
- the old system still accepts changes;
- the backup of step 4 is missing or was not checked;
- a member can see another person's record;
- the time agreed for the window runs out.

## Going back

An approved import cannot be undone in the portal. Until step 9 is signed and no member has been invited, go back as a whole:

1. Close the portal to everyone and stop the app and the worker.
2. Keep a copy of the current database, for finding the fault.
3. Restore the backup of step 4 into a **new** database, and its files. Compare rows and fingerprints before using it.
4. Point the app and worker at the restored database, and check `/api/health`.
5. Let people change the old system again, and tell both directors.
6. Find the cause, correct the source and start again from step 1 of the window.

**After members have been invited or have paid, do not restore an old backup.** It would lose what they did. Correct single records through the reviewed steps instead, and ask the Board if that is not
enough.

## Inviting members

1. Start with a small group that both directors choose. Size: to agree.
2. Invite each person from their member record. The portal has no button for inviting many at once, and only people with an email get one.
3. Wait before the next group. How long: to agree. Look at failed messages, sign-in problems and questions first.
4. Stop the invitations if anyone reports another person's details, or if more messages fail than agreed.
5. People without an email, or whose email is shared by two records, are contacted by Membership in the usual way. Never invent an address.

People see what is missing from their profile when they sign in, and complete it themselves.

## The old system

- Read-only for as long as ICF Nigeria decides. End date: to agree.
- Nobody enters the same payment or member in both places.
- Afterwards, keep or delete the old lists as the privacy lead decides (D21). Deleting them needs its own written approval.

## Practise it

`npm run rehearse:migration` practises the import, rollback and recovery with invented files on one computer. It proves the steps, not the time they take on a real server or with real amounts of data.
