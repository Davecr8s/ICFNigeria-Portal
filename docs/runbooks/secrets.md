# Runbook: changing a secret

For technical support. **DRAFT:** no server exists yet. Practised on one computer with invented data: see the [rehearsal](../evidence/p36/operations.md).

Change a secret when somebody who knew it leaves, when it may have been seen, and otherwise once a year (our proposal, D20). Never send one by email or chat, and never put one in this project. Say who changed what and when, never the value.

| Secret                                | Who holds it                     | How to change it                                                                                                 | What people notice                |
| ------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `AUTH_SECRET`                         | Host's secret store              | The steps below. **Never replace the setting alone**                                                             | Everyone signs in again           |
| Password in `DATABASE_URL`            | Host's secret store              | Change it in the database, then in the settings, then restart the portal and the worker                          | A minute without the portal       |
| Password in `DATABASE_MIGRATION_URL`  | Host's secret store              | Change it in the database and for the migration and backup commands                                              | Nothing                           |
| `BACKUP_KEY`                          | Two named people                 | A new one for new backups. Keep the old one: see [backups](backups.md)                                           | Nothing                           |
| `PAYSTACK_SECRET_KEY`                 | Finance and the host             | Make a new one at the provider, put it in the settings, restart, then end the old one                            | New payments may wait a minute    |
| `PAYMENTS_WEBHOOK_SECRET`             | Finance and the host             | The same. Notices that are refused meanwhile are found by asking the provider                                    | A payment may show a little later |
| `RESEND_API_KEY` (staging)            | The product lead and the host    | Make a new one at Resend that may only send, put it in the settings, restart the worker, then delete the old one | Nothing                           |
| `SITE_PASSWORD` (staging)             | The product lead and the testers | Replace it, restart the portal, tell the testers by phone                                                        | Testers are asked again           |
| Keys of storage and scanning services | Not chosen (D19)                 | Written when they are connected                                                                                  |                                   |

The first two people who can change them are not named yet (D20).

## `AUTH_SECRET`

The keys of everyone's sign-in codes are stored encrypted with it. If only the setting were replaced, every officer would be locked out.

1. Choose a quiet time and tell people. The portal is away for a few minutes.
2. Take a backup.
3. Make a new one: `openssl rand -hex 32`.
4. **Stop the portal and the worker.** The command refuses to run while they are connected.
5. With the old value still in `AUTH_SECRET` and the new one in `NEW_AUTH_SECRET`, run `node dist/new-secret.mjs` once. It changes everything or nothing.
6. Put the new value in `AUTH_SECRET`, remove `NEW_AUTH_SECRET`, and start both again.
7. Sign in with a code. The same password and the same app still work.

What ends: every signed-in session, links in emails that were not used yet (confirm an address, choose a password) and the personal links of guests to their events. People ask for a new link.

**To go back,** run the same steps with the two values exchanged. Restoring the backup also works, with the old value.

## If a secret was seen by a stranger

Treat it as an incident: see [running the portal](operations.md). Change it first, then look at what was done with it.
