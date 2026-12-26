# Runbook: moving to the portal

**Status: ready to be reviewed. NOT approved. Nothing here may be done with real data, real people or a real address** until the person named for that step signs. Covers MIG-04, MIG-06 and OPS-06. What is confirmed today: [cutover readiness](../cutover-readiness.md). The answer today is **No-go** for every step.

Dates, names, group sizes and time limits marked "to agree" belong to ICF Nigeria. Nobody fills them in by guessing.

## Which way

| Situation                                 | Way           | What may move                                                                                            |
| ----------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| Nobody uses the portal yet (today)        | **First**     | The whole order below                                                                                    |
| Release 1A is in use, and more is to come | **Remaining** | Only parts that were never moved and are named in the approval. A new Global report may come at any time |

**Never repeat a part of Release 1A.** Its lists, payments, balances and January register went in once. Release 1B brings no old records: opening it is a change of settings, with its own [go or no-go](../release-1b-readiness.md). The check refuses a repeat by name, and the portal refuses the same file, payment and register again.

## Four permissions

Each step needs its own signature. One never covers another, and a Go for the release covers none of them.

| Step                     | Who permits it                        | Cannot be taken back because                                                 |
| ------------------------ | ------------------------------------- | ---------------------------------------------------------------------------- |
| Add the portal's address | The person named for the domain (D17) | Others may have seen it. The record itself can be removed                    |
| Load real records        | Board, or its delegate                | Before invitations only the whole restore undoes it. Afterwards nothing does |
| Invite the first members | Both directors together               | An email that was sent cannot be called back                                 |
| Open live payment        | Board, on the advice of Finance       | Money has moved                                                              |

## Ask the portal

`npm run check:cutover -- <step>` reads the database and the settings of the server, and says every reason against the step. It changes nothing, and "nothing speaks against it" is not a permission.

| Step                      | Asks                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `address`                 | Whether the checklist for the address is met and signed                                     |
| `first`                   | Whether the window may start: nobody uses it yet, a fresh backup, the right settings        |
| `remaining <part> [part]` | The same when Release 1A is in use. Refuses each part that was added before                 |
| `totals`                  | The counts and sums to compare with the sources, the rows that wait, and who can be invited |
| `invite`, `payments`      | Whether those steps may follow                                                              |
| `back <name of a backup>` | Whether going back to that backup would lose what people did                                |

## Who holds what

Two people of ICF Nigeria for each. The developer holds none of them alone. No password is written here or sent in a message.

| Account or right                     | First holder  | Second holder | Open question |
| ------------------------------------ | ------------- | ------------- | ------------- |
| Domain and DNS                       | Not confirmed | Not confirmed | D17           |
| Server and database                  | Not confirmed | Not confirmed | D17           |
| Sending email                        | Not confirmed | Not confirmed | D18           |
| File storage and virus scanning      | Not confirmed | Not confirmed | D19           |
| Paystack                             | Not confirmed | Not confirmed | D09           |
| Zoom (Release 1B only)               | Not confirmed | Not confirmed | D13           |
| Backup key                           | Not confirmed | Not confirmed | D20           |
| Old lists and register, to lock them | Not confirmed | Not confirmed | D01, D04      |
| May stop the move                    | Not confirmed | Not confirmed | D16, D20      |

## Before the day

One "no" means wait.

- [ ] The [checklist](../cutover-readiness.md) says Go for the step, and the paper is signed.
- [ ] The trial on staging used approved anonymous samples, and both directors signed its totals.
- [ ] **The portal was opened for real records by a change of its own.** Today the code refuses real members, payments, registers and invitations in production, and no setting changes that. The change is written, approved, reviewed and tried on staging only for this day, and closed again afterwards. See [decision 40](../decisions/0040-the-move-to-the-portal.md).
- [ ] Two people who may approve each kind of file are there, or support adds every file. Neither director is in the register, or a stand-in is named (D32).
- [ ] The [route for renewals without the portal](interim-renewals.md) is approved (D01) and works on the day.
- [ ] Members know when the lists are closed, and whom to ask.

## The day

Day, length of the window and the latest hour to stop: **to agree**. Write down the time and the person beside each step.

| Step | Who                 | Action                                                                                                                                        | Stop if                              |
| ---- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1    | Both directors      | Announce the hour after which nobody changes the old lists or the register                                                                    | Somebody still needs to              |
| 2    | IT                  | Make the old lists read-only. **Try to change one record and see it refused**                                                                 | It accepts the change                |
| 3    | Source owners       | Make one dated copy of each source and keep it in the restricted place. Write down its rows and totals **from the source**, not from the copy | A total is not known                 |
| 4    | IT                  | Portal closed to members: `INVITATIONS_MODE`, `APPLICATIONS_MODE` closed, `PAYMENTS_MODE` disabled. Stop the portal and worker                |                                      |
| 5    | IT                  | Make an encrypted backup, restore it somewhere else and compare. Write down its name. See [backups](backups.md)                               | Not both answers are `yes`           |
| 6    | IT                  | `check:cutover -- first` (or `remaining`). Start the portal and the worker                                                                    | It says NO                           |
| 7    | Membership          | Master List, then old forms, then the Global report. Send the whole list again: rows already held give No change                              | A row belongs to someone else        |
| 8    | Finance             | Earlier payments, then opening balances. Explain each difference in writing                                                                   | A difference that nobody can explain |
| 9    | Finance, Membership | The January register, all three sheets at once, with both approvals                                                                           | Its totals are not those of the bank |
| 10   | Both directors      | `check:cutover -- totals`: compare with step 3, line by line. Open records of their own choice. How many: to agree                            | Any number differs without a reason  |
| 11   | Both directors      | Settle or list each row that waits (below), and **sign the totals**                                                                           | One will not sign                    |
| 12   | IT                  | Make and check a second backup. Close the imports again: `HISTORY_MODE=closed`                                                                | The backup fails                     |
| 13   | Both directors      | Sign the permission to invite. Then the first group, below                                                                                    | `check:cutover -- invite` says NO    |

Payments open later, on another day, with their own signature. First one real payment of a small amount, matched to its bank line and returned.

## Rows that wait

A row is never made to fit. It waits, and the rest goes on.

| Why it waits                             | Who decides         | How                                                                             |
| ---------------------------------------- | ------------------- | ------------------------------------------------------------------------------- |
| No Chapter ID                            | Membership Director | A number in the source. Never invented (D06)                                    |
| Two people share an email                | Membership Director | Says in the portal whether it is one person or two. Until then neither is added |
| A name or detail differs from our record | Membership Director | Our record stays. A correction goes through its own request                     |
| Here, but not in the newest Master List  | Membership Director | Nothing is removed. `totals` gives the record numbers                           |
| No amount, no date, or an unknown person | Finance Director    | Looks for the evidence. Never estimates                                         |
| Same reference with another amount       | Finance Director    | Finds out which source is right                                                 |
| Bank money without an owner              | Finance Director    | Stays on the register's page until its owner is found                           |

Rows left at step 11 go on a signed list with an owner and a day. They do not stop the move unless their total is above a limit: to agree.

## Inviting members

1. A small first group that both directors choose. Size: to agree. Everyone in it knows that it is coming.
2. Invite each person from their member record. The portal has no button for many at once, on purpose.
3. Wait before the next group. How long: to agree. Look at the alerts, failed messages, sign-in problems and questions first.
4. **Stop at once** if somebody sees another person's details, or more messages fail than agreed: set `INVITATIONS_MODE=closed` and restart. This stops new ones. Those already sent still work, so cancel each on its record, or stop the portal.
5. People without an email, or whose email is shared or already has an account, are contacted by Membership in the usual way. `totals` counts them. Never invent an address.
6. An invitation works for 14 days, and its link for 72 hours. People complete what is missing from their profile themselves.

## Watching

For the first days, how many: to agree. A named person looks each morning and evening.

| Look at                               | Good                                                                                                                         | Do                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Alerts                                | None. Look **two minutes after a start**: the worker marks itself once a minute, so an earlier look says that it has stopped | [Running the portal](operations.md)   |
| `/api/health`, from outside           | `ok` twice                                                                                                                   | "The portal does not answer" there    |
| Background jobs, failed messages      | None                                                                                                                         | [Failed jobs](failed-jobs.md)         |
| `check:cutover -- totals`             | The signed totals, and nothing else                                                                                          | A changed old total is an incident    |
| Payment notices, once payment is open | "Needs checking" is empty                                                                                                    | [Payment notices](payment-notices.md) |
| Backup of the night                   | Whole                                                                                                                        | [Backups](backups.md)                 |

## When to go back

| What is seen                                                         | Before the first invitation | After it                                                                                  |
| -------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| Rows or totals differ and nobody can say why                         | Go back                     | Stop invitations. Correct single records                                                  |
| The old lists still accept changes                                   | Go back                     | Lock them. Compare again                                                                  |
| The backup of step 5 is missing or not whole                         | Do not start                | Make one now                                                                              |
| Somebody sees another person's record                                | Go back                     | **Stop the portal.** Privacy lead at once, also at night. See [operations](operations.md) |
| The portal does not answer, and is not back within the time to agree | Go back                     | [Previous build](operations.md), which keeps every record                                 |
| A payment is recorded wrongly                                        | Payment is not open yet     | `PAYMENTS_MODE=disabled`. Finance corrects it with two people                             |
| The latest hour to stop has passed                                   | Go back                     | Not possible any more                                                                     |

The person named under "May stop the move" decides alone, at once, and explains afterwards. Nobody needs permission to stop.

## Going back as a whole

Only while `check:cutover -- back <name of the backup of step 5>` finds nothing. **After members were invited, joined or paid it says NO:** a restore would lose what they did.

1. Stop the portal and the worker. Keep the present database and files, for finding the fault.
2. Restore the backup of step 5 into a **new** database and folder. Both answers must be `yes`.
3. Point the portal and worker at them, start, and look at `/api/health`.
4. Open the old lists again. Members use the approved route without the portal, below.
5. Both directors tell those who were waiting. IT writes down the time and what was lost: nothing of the members, if this list was followed.
6. Correct the source, and begin again at step 1 on another day. The same files give the same result.

## If the portal cannot be used

1. **Renewals:** the [interim route](interim-renewals.md), with its references and one register. **It exists only once the Board approves D01.** Until then there is no approved route, and the Board must say what members should do.
2. **New applications:** as ICF Nigeria takes them today. Nobody enters them in both places.
3. **Paying online:** closed. Nobody is told that a payment has arrived before Finance sees it at the bank.
4. **Events, minutes, handover:** as today. They belong to Release 1B.
5. **What was recorded outside** goes in once, later, as a file with both approvals. Nobody types it in afterwards.
6. The first contact tells members, in words that both directors agreed before the day.

## The old lists afterwards

- Read-only for as long as ICF Nigeria decides. Last day: to agree. They are the proof if a total is questioned.
- Nobody writes the same payment or member in both places.
- After that day the privacy lead decides whether they are kept or deleted (D21). Deleting needs its own written approval.

## Practise it

`npm run build`, then `npm run rehearse:cutover -- <report file>`, practises this order on one computer with invented files: the first import, the backup and test restore, the final files, a stop and the way back, the second attempt, the totals, the first invitations, a fault found too late, and a repeat that is refused. [Last report](../evidence/p36/cutover.md). `npm run rehearse:migration` tries the files in more detail, and `npm run rehearse:recovery` a payment outage.

It does not prove the time that a real server needs, the locking of the old lists, real email, or real payments.
