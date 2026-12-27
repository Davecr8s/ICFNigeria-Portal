# Release 1B: go or no-go

Made by `npm run readiness`. Do not edit it by hand: change `tests/release/gate-1b.ts` and run the command again.

**Answer: No-go.**

The portal is not ready for members. It stays on the development computer with invented data. Nothing may be deployed, no real record may be loaded, and online payment stays closed.

| State       | Items |
| ----------- | ----- |
| Met         | 0     |
| Partly met  | 4     |
| Not met     | 4     |
| Not started | 2     |

- Requirements of Release 1B that passed acceptance: 0 of 20
- Gate 0: not passed
- Developer’s rehearsal: 15 cases passed, 0 failed, 3 blocked, 1 need a person, 0 not run. See the [UAT register](uat-register.md)
- Defects that block the release and are open: 0
- Decisions that these items wait for: D10, D11, D12, D13, D14, D15, D16, D18, D21, D22, D23, D24, D26, D33. The questions are on the [Gate 0 sheet](gate-0.md)

## Checklist

"Partly met" means that the developer has shown something with invented data on one computer. It never means that ICF Nigeria accepted it.

| ID       | Item                  | What must be true                                                                                 | State           | Shown so far                                                                                                                                  | Still needed                                                                                   | Who acts                                             | Decisions     | Evidence                                                                                                                                   |
| -------- | --------------------- | ------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| GO-1B-01 | Release 1A            | Release 1A is live, accepted and stable, because 1B uses its members, roles and files             | **Not started** | Release 1A is a no-go                                                                                                                         | Everything in the checklist of Release 1A                                                      | Board, or the person it names in writing             | D26           | [release-1a-readiness.md](release-1a-readiness.md)                                                                                         |
| GO-1B-02 | Requirements          | Each requirement of Release 1B has passed its acceptance test                                     | **Partly met**  | Each one is built and has a case that the developer performed with invented data. No owner has performed one                                  | The owners perform the acceptance tests on a staging copy and sign the results                 | Education Director, Secretary and President          | D16           | [traceability.csv](traceability.csv), [uat-register.md](uat-register.md)                                                                   |
| GO-1B-03 | Events                | Who approves events, what the public sees, who may register and how many are confirmed in writing | **Partly met**  | The Board said that the Membership Director approves, that other directors may stand in, and that places are limited. The portal follows this | The written confirmation                                                                       | Board                                                | D12           | [0028-events.md](decisions/0028-events.md), [events.test.ts](../tests/integration/events.test.ts)                                          |
| GO-1B-04 | Attendance and Zoom   | One real attendance report was read, and what the Zoom account supports is known                  | **Not started** | Files work without Zoom. Everything about Zoom was tried with a practice Zoom that can fail, refuse or answer too late                        | The owner of the account, its licence, and an anonymous sample of a report                     | Education Director and the owner of the Zoom account | D13           | [zoom.md](zoom.md), [0029-zoom-and-attendance.md](decisions/0029-zoom-and-attendance.md)                                                   |
| GO-1B-05 | Certificates          | The minimum attendance, the words, the signatories and any credit are approved in writing         | **Not met**     | The portal has a place for each rule, needs two people for each, and never prints credit by itself                                            | Every one of these rules, and permission to use the logo and signatures                        | Education Director and Board                         | D11, D22, D33 | [0030-who-qualifies.md](decisions/0030-who-qualifies.md), [0031-certificates.md](decisions/0031-certificates.md)                           |
| GO-1B-06 | Reports               | The Education Director agrees how each figure is counted, with one realistic webinar              | **Partly met**  | One invented webinar was followed from registration to a corrected certificate, and every report agreed                                       | The review by the Education Director                                                           | Education Director                                   | D16           | [0032-education-reports.md](decisions/0032-education-reports.md), [webinar.test.ts](../tests/integration/webinar.test.ts)                  |
| GO-1B-07 | Minutes and decisions | Who approves and reads minutes, and how long they are kept, is approved in writing                | **Not met**     | Drafted and tested: every version is kept, and only the Board reads what was opened to it                                                     | The written answers, and how decisions of the Board are recorded                               | Board and Secretary                                  | D10, D14      | [0033-minutes-and-decisions.md](decisions/0033-minutes-and-decisions.md), [0034-minutes-stand-ins.md](decisions/0034-minutes-stand-ins.md) |
| GO-1B-08 | Leadership handover   | Who agrees to a handover is ratified, and one was practised with the real officers                | **Partly met**  | A handover with invented people ended the old session at once, moved the open cases and kept the history                                      | Ratification of the role matrix, and the practice                                              | President and Secretary                              | D15           | [0035-leadership-handover.md](decisions/0035-leadership-handover.md), [handovers.spec.ts](../tests/e2e/handovers.spec.ts)                  |
| GO-1B-09 | Notices and resources | The resources, who may use them, and the notices to members are approved                          | **Not met**     | Both were tested. A server rehearses notices but cannot send one                                                                              | The list of resources, an email service, and a decision about messages that members may refuse | Membership Director and Board                        | D18, D23, D24 | [0036-board-totals-notices-and-resources.md](decisions/0036-board-totals-notices-and-resources.md)                                         |
| GO-1B-10 | Security and privacy  | An independent person reviewed the parts of 1B, and the privacy lead approved their data          | **Not met**     | The developer reviewed them at P34. Attendance, certificates and minutes are in the privacy draft                                             | Both reviews, by people who did not build the portal                                           | IT reviewer and the privacy lead                     | D16, D21      | [security-review-p34.md](security-review-p34.md), [privacy.md](privacy.md)                                                                 |

## Sign-off

Nobody may sign for another person, and the developer may not sign as technical reviewer. Names and signed papers stay outside this project. Here we note only the day, and where the paper is kept.

| Who                                              | Confirms                                                       | Signed on  | Kept |
| ------------------------------------------------ | -------------------------------------------------------------- | ---------- | ---- |
| Education Director                               | Events, attendance, who qualifies, certificates and reports    | Not signed |      |
| Approvers of certificates, once ratified (D11)   | Who may approve a list, the words and the signatories          | Not signed |      |
| President                                        | Minutes, decisions, handovers and notices                      | Not signed |      |
| Secretary                                        | Minutes, decisions, handovers and notices                      | Not signed |      |
| Technical reviewer, independent of the developer | Security, private files, background work and Zoom              | Not signed |      |
| Board, or the person it names in writing         | The policies, the remaining risks, and the decision to release | Not signed |      |

## While the answer is no-go

1. **Events, attendance and certificates stay as ICF Nigeria does them today.** Nobody is asked to register in the portal, and it issues no certificate.
2. **Minutes and decisions stay where the Secretary keeps them.** No real minute is loaded.
3. **Officers change in the way that ICF Nigeria uses now.** The portal has no real officer yet.
4. Each part has a setting of its own and is closed on a server until its rules are approved. Release 1A may open without them.

## If the answer becomes go

1. Repeat the checks of steps P34 to P38 on staging, with the build that is to be released, and run this command again.
2. Ask the Board, or its delegate, for a separate written approval of the live change: which build, which day, which data, and who may stop it.
3. Follow the [cutover runbook](runbooks/cutover.md). Stop at the first condition in "When to stop".
4. An approval for 1A does not cover this release, and this one does not cover a part that is still closed.
