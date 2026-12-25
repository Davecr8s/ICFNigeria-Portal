# Zoom: what it can do, and what is still unknown

The portal does not connect to Zoom. It has a practice Zoom for development and tests, and it takes attendance from a file. This page says what a real connection needs. Rules: [decision 29](decisions/0029-zoom-and-attendance.md).

Zoom's own documents were read on 25 December 2026. They change, so read them again before anyone builds the connection.

## What each task needs

"Read" means that the page of the document itself was read. "Summary" means that only a search summary of it was seen, which is weaker.

| Task                                     | What Zoom's documents say                                                                                                                                                                                                                                                                   | How sure | ICF Nigeria has to show                                        | In the portal                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------- | ------------------------------------------ |
| Sign the portal in                       | A "Server-to-Server OAuth" app asks for a key that works for one hour. An account administrator allows each permission                                                                                                                                                                      | Read     | Who owns the account, and who may create such an app           | Off, not built. No place to enter a key    |
| Make, change and cancel a meeting        | `POST /users/{id}/meetings`, permission `meeting:write`. Up to 100 a day for a user on the free plan and 300 on a paid plan. One passage says 100 for all                                                                                                                                   | Summary  | One practice meeting in the real account                       | Off. Tried with the practice Zoom          |
| Register one person for a meeting        | `POST /meetings/{id}/registrants`, permission `meeting:write`. The host needs a licence. At most 4,999 people. Three requests a day for the same person and meeting                                                                                                                         | Summary  | The host's licence. What happens when an address is sent twice | Off. Tried with the practice Zoom          |
| Find a registration again                | `GET /meetings/{id}/registrants`, from the Pro plan                                                                                                                                                                                                                                         | Summary  | That the list can be searched soon after a registration        | Off. Tried with the practice Zoom          |
| Webinars                                 | The same tasks under `/webinars`, with the Pro plan and the Webinar add-on                                                                                                                                                                                                                  | Summary  | That ICF Nigeria has the add-on                                | Off. Tried with the practice Zoom          |
| Fetch the attendance report of a meeting | `GET /report/meetings/{id}/participants`, from the Pro plan, permission `report:read:admin`. Gives name, address, join time, leave time and seconds. The address is empty for people outside the host's account. The registrant number comes only when asked for. Nothing older than a year | Read     | The plan, the permission, and one report with invented names   | Off, not built                             |
| Download the attendance report as a file | The host can do this in Zoom. The headings, the way dates are written and the time zone could not be read in Zoom's help pages                                                                                                                                                              | Unknown  | One real file with names and addresses replaced                | Built. Someone says what each column holds |

Speed limits (read): one, ten or forty large requests a second on the Free, Pro and Business plans, and more for small ones. When Zoom says "too many", the document names no header that says how long to wait.

Sources: [Meetings](https://developers.zoom.us/docs/api/meetings/), [limits](https://developers.zoom.us/docs/api/rate-limits/), [Server-to-Server OAuth](https://developers.zoom.us/docs/internal-apps/s2s-oauth/).

## Not known, and it matters

- Whether Zoom refuses, repeats or ignores a second registration with the same address. The portal therefore always looks first.
- How to find a session again when Zoom made it but its answer was lost. The practice Zoom finds it by our event ID. A real one may not be able to. Until that is proven, automatic creation stays off.
- Whether Zoom or the portal should send the joining email. Both would confuse people.

## What the practice webinar of P30 did not show

An invented webinar ran from draft to corrected certificate with a file and no Zoom. It proves nothing about the real account. The gaps are listed in [its record](evidence/p30/webinar.md).

## Before a real connection is built

1. ICF Nigeria answers D13: plan, account owner, meetings or webinars, and one sample report without real names.
2. The Education Director approves a practice meeting with invented people.
3. The product lead approves the external service and the developer reads Zoom's documents again.
4. The key goes into the secret store of the host, never into the database, a form, a log or a message. The app gets only the permissions in the table that are used.
5. A decision record replaces the parts of decision 29 that the real account proves wrong.

## Never stored or logged

Passcodes, host links, host keys, personal joining links, recordings, and the names or addresses in failures. The gateway in `src/modules/education/zoom.ts` has no field for any of them.
