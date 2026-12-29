# Identity

Member records: Chapter IDs, verified ICF Global links, joined duplicates, Chapter status, invitations and requests to change protected
details, the member's own profile, the member directory and privacy requests. Sign-in, change of email and permissions live in
`src/platform`.

| File                                | Holds                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `rules.ts`                          | Status steps, reasons to hold a merge, reading Global evidence. No database    |
| `requests.ts`                       | Asking for, deciding and withdrawing a protected change                        |
| `invites.ts`                        | Inviting an existing member to their record                                    |
| `records.ts`                        | What staff, the President and the member see, the member export and the totals |
| `profile.ts`, `profile-fields.ts`   | What a member changes alone, its checks and the tasks to complete              |
| `directory.ts`                      | Who appears, who may look and which fields leave the database                  |
| `oversight.ts`, `oversight-mode.ts` | What the super admin sees of members, and whether that is open                 |
| `privacy.ts`                        | Requests about a person's own data                                             |
| `activation.ts`, `renewals.ts`      | The first period, renewing, lapsing, the renewal list and the unpaid export    |

**Playbook steps:** P13 to P16. See decisions [15](../../../docs/decisions/0015-identity-and-status.md),
[16](../../../docs/decisions/0016-profile-and-directory.md), [17](../../../docs/decisions/0017-fees-invoices-and-activation.md) [18](../../../docs/decisions/0018-renewals.md) and
[53](../../../docs/decisions/0053-the-super-admin-and-members.md).

Other code imports this module only through `index.ts`.
