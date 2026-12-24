# Identity

Member records: Chapter IDs, verified ICF Global links, joined duplicates, Chapter status, invitations and requests to change protected
details. Sign-in, change of email and permissions live in `src/platform`. The profile and the member directory are not built yet.

| File          | Holds                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| `rules.ts`    | Status steps, reasons to hold a merge, reading Global evidence. No database |
| `requests.ts` | Asking for, deciding and withdrawing a protected change                     |
| `invites.ts`  | Inviting an existing member to their record                                 |
| `records.ts`  | What staff, the President and the member see                                |

**Playbook steps:** P13, P14. See [decision 15](../../../docs/decisions/0015-identity-and-status.md).

Other code imports this module only through `index.ts`.
