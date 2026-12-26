# Settings: what is approved, draft or closed

**No business rule in the portal is approved in writing.** This page says how each switch stands. What each one does is explained in [.env.example](../../.env.example), and the code checks them at every start.

"Refused" means that a server does not start with it. Opening such a feature is a change of the code, after the decision, with a review and a new acceptance test. Changing a setting is not enough.

| Setting               | On a computer for practice | Staging today            | Production today                            | Waits for          |
| --------------------- | -------------------------- | ------------------------ | ------------------------------------------- | ------------------ |
| `EMAIL_MODE`          | Saved to a folder          | Off. No service built    | Off. No service built                       | D18                |
| `STORAGE_MODE`        | A folder                   | Off. No service built    | Off. No service built                       | D19                |
| `SCAN_MODE`           | Knows only the test virus  | Off. No service built    | Off. No service built                       | D19                |
| `PAYMENTS_MODE`       | Practice provider          | Nobody can pay           | Nobody can pay                              | D09                |
| `APPLICATIONS_MODE`   | Open                       | Closed. May be opened    | Refused until services and notice are ready | D02, D18, D19, D21 |
| `IMPORTS_MODE`        | Open                       | Closed. Needs storage    | Closed. Nothing can be added to the records | D04, D06, D21      |
| `HISTORY_MODE`        | Open                       | Closed. Needs storage    | Refused                                     | D01, D15, D32      |
| `INVITATIONS_MODE`    | Open                       | Refused                  | Refused                                     | Signed totals, D16 |
| `STATUS_CHANGES_MODE` | Open                       | Refused                  | Refused                                     | D28                |
| `DIRECTORY_MODE`      | Open                       | Refused                  | Refused                                     | D05                |
| `INVOICES_MODE`       | Open                       | Refused                  | Refused                                     | D02, D03           |
| `RENEWALS_MODE`       | Open                       | Refused                  | Refused                                     | D01, D03, D24      |
| `CORRECTIONS_MODE`    | Open                       | Refused                  | Refused                                     | D07                |
| `TRANSFERS_MODE`      | Open                       | Refused                  | Refused                                     | D08, D27           |
| `RECONCILIATION_MODE` | Open                       | Refused                  | Refused                                     | D30                |
| `EVENTS_MODE`         | Open                       | Refused                  | Refused                                     | D12, in writing    |
| `ATTENDANCE_MODE`     | Open                       | Refused                  | Refused                                     | D13, D21           |
| `ELIGIBILITY_MODE`    | Open                       | Refused                  | Refused                                     | D11                |
| `CERTIFICATES_MODE`   | Open                       | Refused                  | Refused                                     | D11, D22           |
| `ZOOM_MODE`           | Practice Zoom              | Off. No connection built | Off. No connection built                    | D13                |
| `MINUTES_MODE`        | Open                       | Refused                  | Refused                                     | D14, D21           |
| `HANDOVER_MODE`       | Open, with recovery        | Refused                  | Refused                                     | D15                |
| `NOTICES_MODE`        | Open                       | Rehearsal only           | Refused                                     | D21, D24           |
| `RESOURCES_MODE`      | Open                       | Refused                  | Refused                                     | D23                |

So **staging can show the public pages today, and nobody can sign in there,** because the first officers need an email service for their link (D18). Owners need more than that to perform their acceptance tests. Which features may be opened on staging for the tests, with invented data, is a decision for the product lead and the owners before the first session.

## Rules that were agreed, and how we know

| Rule                                                                                         | Agreed by                              | In writing?                                |
| -------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------ |
| Logo, indigo and cyan, the photographs                                                       | Board, as reported by the product lead | No. [Record 8](../decisions/0008-brand.md) |
| 20 minutes without activity, three wrong passwords, password and code again after 10 minutes | Product lead, as super admin           | In the [log](../implementation-log.md)     |
| The Membership Director decides applications, the Board sees results                         | Product lead                           | Waits for D10                              |
| The Membership Director approves events. Places are limited. Visitors register               | Board, as reported by the product lead | Waits for D12                              |
| The Membership Director or the Secretary stands in for minutes                               | Product lead                           | Waits for D14                              |

Everything else is a default of ours, named in its [decision record](../decisions/README.md) and closed on every server.
