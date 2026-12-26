# Accounts and their owners

**Names of services only. Never write a password, key, code, account number or personal phone number here.** "Not confirmed" means that nobody at ICF Nigeria has told us. We do not guess.

ICF Nigeria should own each account, on an address that is not personal, with two people who can sign in and two-step verification. The developer gets a login of their own where needed, and loses it at the end of the work.

| Service or right                      | Used for                                 | State                                                                 | Owner         | Second holder | Decision |
| ------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------- | ------------- | ------------- | -------- |
| Domain icfnigeria.org and its records | Address of the portal                    | Exists for the website. Holder unknown                                | Not confirmed | Not confirmed | D17      |
| Website (WordPress) and its host      | Links to the portal                      | Exists. Holder unknown                                                | Not confirmed | Not confirmed | D17      |
| Host of the portal, staging           | Trying each release                      | Does not exist                                                        | Not confirmed | Not confirmed | D17      |
| Host of the portal, production        | The live portal and its database         | Does not exist                                                        | Not confirmed | Not confirmed | D17      |
| Place for backups                     | Copies away from the server              | Does not exist                                                        | Not confirmed | Not confirmed | D17, D20 |
| Backup key                            | Opening a backup. Nobody can replace it  | Does not exist                                                        | Not confirmed | Not confirmed | D20      |
| Email service and sending address     | Links, receipts, reminders               | Not chosen. The portal has no connection yet                          | Not confirmed | Not confirmed | D18      |
| Shared mailbox of Membership          | News about applications                  | Not confirmed                                                         | Not confirmed | Not confirmed | D18      |
| File storage and virus scanning       | Private documents                        | Not chosen. The portal has no connection yet                          | Not confirmed | Not confirmed | D19      |
| Paystack                              | Online payment                           | ICF Nigeria's account not confirmed. The portal has no connection yet | Not confirmed | Not confirmed | D09      |
| Bank account and its statements       | Transfers and payouts                    | Belongs to ICF Nigeria. The portal reads files only and has no access | Not confirmed | Not confirmed | D08, D09 |
| Zoom                                  | Events and attendance reports            | Account not confirmed. The portal has no connection                   | Not confirmed | Not confirmed | D13      |
| ICF Global reports                    | Checking memberships                     | Who receives them is not confirmed                                    | Not confirmed | Not confirmed | D04      |
| WhatsApp groups                       | Outside the portal                       | Changed by hand                                                       | Not confirmed | Not confirmed | D24      |
| Place for the source code             | Code, checks and releases                | None. The code is on the developer's computer only                    | Not confirmed | Not confirmed | D16      |
| Place for alerts and outside checks   | Telling somebody that the portal is down | Not chosen                                                            | Not confirmed | Not confirmed | D20      |

## Access inside the portal

Kept in the portal itself, on the "Staff access" page, never in a list here. A new system starts with two people only: the first President and Secretary, set up once with `node dist/first-officers.mjs` after a minute of the Board names them. They give every other role together. See [staff access](../runbooks/staff-access.md).

| Administrator right                      | Who, by role                                              |
| ---------------------------------------- | --------------------------------------------------------- |
| Give a role                              | President and Secretary, one asks and the other approves  |
| Give or reset the President or Secretary | The other officer asks, the super admin approves          |
| Remove access at once                    | President or Secretary                                    |
| Fill an empty office                     | Closed until the Board approves the procedure (D15)       |
| Server, database and secrets             | Two people named by ICF Nigeria. Not confirmed (D17, D20) |

**Whoever runs the server can read the database.** No role in the portal prevents that. So choose this person as carefully as an officer, and have an agreement in writing (D21).

## Look at this list

At each change of an office, when an engineer leaves, and once a year. Whoever checks it writes the day in the minutes of the meeting, not here.
