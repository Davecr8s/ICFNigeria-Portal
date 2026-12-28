# Runbook: staff and Board access

| Need                                              | What to do                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First President and Secretary                     | Once per new system, after Board approval: `node dist/first-officers.mjs` (locally `npm run access:first-officers`). It asks for names, emails and the minute reference, and refuses if either office was ever set up                                                                                                   |
| First super admin, on a computer for development  | `npm run admin:setup`, typed by that person in a terminal. It asks for the name, the email address and a new password, which stays invisible. Running it again replaces the password. It refuses on staging and production: there the officers give the role. Then sign in at `/admin` and set up two-step verification |
| Give someone a role                               | One officer asks in **Staff access**, the other approves there. The person gets a link to choose a password, then sets up two-step verification                                                                                                                                                                         |
| Remove a role                                     | Either officer: **Staff access**, Remove access, with a reason. All that person's browsers are signed out. The other officer then marks it reviewed                                                                                                                                                                     |
| Lost phone, backup codes still held               | Sign in with a backup code. To move to a new phone, ask for the reset below                                                                                                                                                                                                                                             |
| Lost phone and backup codes                       | Speak to the person by phone or face to face, then one officer asks for a reset and the other approves. They get a link for a new password and set up a new phone                                                                                                                                                       |
| Someone leaves an office and a successor is known | One of the President, Membership Director and Secretary asks in **Handovers**: who leaves, who comes in, the first day, and where the approval is written down. Another of them approves. See the steps below                                                                                                           |
| Someone must lose access now                      | President or Secretary: **Staff access**, Remove access. Do not wait for a successor. The other officer, or the super admin for an officer, reviews it                                                                                                                                                                  |
| President or Secretary lost phone and codes       | The other officer asks for a reset. The super admin approves it                                                                                                                                                                                                                                                         |
| Both officers gone at once                        | The recovery below. Switched off until the Board approves it (D15)                                                                                                                                                                                                                                                      |
| All three offices and the super admin gone        | Not possible in the portal. The Board decides with whoever runs the server                                                                                                                                                                                                                                              |
| "Too many attempts"                               | Wait 15 minutes. If the person did not cause it, check the audit history for failed sign-ins                                                                                                                                                                                                                            |
| Startup says "a test account exists"              | The database holds an address ending in `.test`. Stop. Find out how it got there before doing anything else, because sample data may be mixed with real records                                                                                                                                                         |

## Handover, step by step

Closed on staging and production until D15 is answered (`HANDOVER_MODE`). Try it only with invented people.

1. **Ask.** Choose who leaves and which role, and enter the new person's own email address. Leave the day empty for "as soon as it is approved".
2. **Check the list of open cases.** A case about the new person will not move. Decide who takes it.
3. **Approve.** Somebody from another of the three offices. If none is free, the page says that the super admin approves.
4. **The new person** gets a link, chooses a password and sets up two-step verification. Never pass on a password, a phone or backup codes.
5. **On the day** the portal ends the old role and starts the new one. This needs the background worker.
6. **Check afterwards:** the handover says "Done", the cases have the new name, and the person who left is refused. Look under "Other roles" for a role they still hold.
7. **Outside the portal:** change mailboxes, bank mandates, Zoom, the payment provider and WhatsApp groups by hand. The portal does not control them.

If the page says "This should have happened by now", ask IT to check the worker. If the access must end at once, use Staff access.

## Recovery of an empty office

Only when no President and no Secretary can act, or when the super admin is gone. It is off unless `HANDOVER_MODE` is `with_recovery`.

1. The Board decides who comes in and writes it in a minute.
2. The Membership Director, or whoever of the three offices is left, asks under "Fill an empty office" with the number of that minute.
3. The super admin approves. For a new super admin, another of the three offices approves.
4. The new officer sets up their account, then fills the other empty office with an ordinary request.
5. The Board reads the record in the audit history at its next meeting.

If the officers still hold their office but cannot be reached, the portal does not offer this. That case waits for the Board's answer.

## Support access

1. The super admin asks in **Support access**: the Chapter ID or email address, a reason and a time of at most two hours. The answer never says whose record it is.
2. The President, the Secretary or the Membership Director approves. The time starts then.
3. The super admin reads the record. Every view is recorded.
4. It ends by itself. Either side can end it sooner.

Until an email provider is connected (D18), links are saved to `.data/email` on a developer's computer and are not sent.
