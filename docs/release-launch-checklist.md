# Launch checklist

**Not started. Do nothing on this list without the permission named in its row.** Today every answer is No-go: see the [decision](release-decision.md). One permission never covers the next row, and a Go for a release permits none of them by itself. Names, days and limits belong to ICF Nigeria.

Tick a row only when it was done and somebody else has seen it.

## A. Before anything exists on a server

| Done | Step                                                                                                      | Who                                  | Permission                            | Stop if                                           |
| ---- | --------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------- | ------------------------------------------------- |
| [ ]  | **Approve the January route, before 1 January 2027.** It does not depend on the portal                    | Board                                | D01, in writing                       | Nobody keeps the register                         |
| [ ]  | Approve the proposal, and name every owner, the technical reviewer, the privacy lead and the delegate     | Board                                | D16, D21, D26                         | A person would check their own work               |
| [ ]  | Choose the host, the address, email, storage and scanning. ICF Nigeria owns each account, with two people | Board, on the advice of the reviewer | D17, D18, D19, and each cost          | An account belongs to one person or the developer |
| [ ]  | Answer the rules for fees, dates, Chapter ID, payments and access                                         | The owner named for each decision    | Each on the [Gate 0 sheet](gate-0.md) | An answer is only spoken                          |

## B. Staging, with invented data

| Done | Step                                                                                    | Who                                 | Permission                   | Stop if                                                 |
| ---- | --------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------- |
| [ ]  | Build the connections to the chosen services, and test each with its test account       | Developer                           | A step of its own, approved  | A live key or a real address is needed                  |
| [ ]  | Read the four database changes that a second person must see: 0017, 0022, 0023 and 0024 | Technical reviewer                  | Their written yes            | A change could lose records                             |
| [ ]  | Set up [staging](handover/staging.md)                                                   | Developer or host                   | Approval for this deployment | Health does not answer from outside                     |
| [ ]  | Repeat every test, the restore, the way back and an alert there                         | Developer, seen by the reviewer     | The same                     | One fails, or an alert reaches nobody                   |
| [ ]  | Perform the [acceptance cases](uat.md) on that build                                    | Every owner                         | The agreed list of cases     | A blocking defect. A major one needs a written decision |
| [ ]  | Review security, privacy and suppliers                                                  | Technical reviewer and privacy lead | Their appointment            | A serious finding is open                               |
| [ ]  | Try the import with approved, anonymous samples                                         | Membership and Finance              | D04 and the privacy lead     | A total differs without a reason                        |
| [ ]  | Train each person, and record the starting figures                                      | Owners                              | D16, D29                     | Somebody cannot do their task alone                     |

## C. The decision

| Done | Step                                                                                   | Who                           | Permission               | Stop if                           |
| ---- | -------------------------------------------------------------------------------------- | ----------------------------- | ------------------------ | --------------------------------- |
| [ ]  | Run `npm run uat` and `npm run readiness` for exactly the build of staging             | Developer                     | None, it changes nothing | The answer is No-go               |
| [ ]  | Sign the [pages](release-sign-off.md), one each                                        | Each person named there       | Their own                | One page is missing, or says hold |
| [ ]  | Decide: go, no-go or hold. Say which build, which day, which data, and who may stop it | Board, or the person it names | The Board's              | A condition is open               |

## D. Production, only after a Go

| Done | Step                                                                                          | Who                   | Permission                     | Stop if                                                    |
| ---- | --------------------------------------------------------------------------------------------- | --------------------- | ------------------------------ | ---------------------------------------------------------- |
| [ ]  | Set up production, closed to everybody. See [environments](environments.md)                   | Two people of IT      | Approval for this deployment   | The build is not the accepted one                          |
| [ ]  | Add the portal's [address](runbooks/web-address.md)                                           | Person for the domain | Address                        | A present record would change                              |
| [ ]  | Move the records: [the day](runbooks/cutover.md#the-day)                                      | Both directors, IT    | Import                         | Any reason to stop in that runbook                         |
| [ ]  | Invite a first small group, then wait                                                         | Membership            | Invitations, by both directors | Somebody sees another person's record                      |
| [ ]  | Open live payment, with one small real payment that is returned                               | Finance               | Live payment                   | The bank line does not match                               |
| [ ]  | Link the public website                                                                       | Website keeper        | Its own                        | Members cannot get help                                    |
| [ ]  | Watch health, alerts, payments and questions every day of the first weeks. How many: to agree | IT and both directors | None, it changes nothing       | See [when to go back](runbooks/cutover.md#when-to-go-back) |

## E. Release 1B

| Done | Step                                                                    | Who                             | Permission                | Stop if                         |
| ---- | ----------------------------------------------------------------------- | ------------------------------- | ------------------------- | ------------------------------- |
| [ ]  | Repeat B and C for events, certificates, minutes, handovers and notices | Education, Secretary, President | A Go for 1B               | Release 1A is not stable        |
| [ ]  | Open one part at a time, with its own setting. No old record moves      | IT                              | The approval of that part | Its rules are not approved      |
| [ ]  | Compare the measures after the first renewals and the first webinar     | Every owner                     | None, it changes nothing  | No starting figure was recorded |
