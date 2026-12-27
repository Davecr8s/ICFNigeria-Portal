# Formal go or no-go

Made by `npm run readiness`. Do not edit it by hand: change the files in `tests/release` and run the command again.

**Release 1A: No-go.** **Release 1B: No-go.**

**Release 1A and 1B are held.** Nobody of ICF Nigeria has decided this. It is held because the conditions are not met, and stays held until the Board, or the person it names in writing, decides otherwise.

Details: [Release 1A](release-1a-readiness.md), [Release 1B](release-1b-readiness.md), [each step of the move](cutover-readiness.md), [comparison with the proposal](release-comparison.md).

## Conditions

| Condition                                                                        | State    | What the checklists say                                                                                    | Signed by                                                                                                                            |
| -------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Membership and Finance confirm that the core work goes on without a break        | **Open** | GO-1A-06: partly met, GO-1A-07: not started, GO-1A-08: not started, GO-1A-18: not met                      | Membership Director (1A): not signed. Finance Director (1A): not signed                                                              |
| The owner of Education and the ratified approvers accept events and certificates | **Open** | GO-1B-03: partly met, GO-1B-05: not met, GO-1B-06: partly met                                              | Education Director (1B): not signed. Approvers of certificates, once ratified (D11) (1B): not signed                                 |
| The Secretary and the President reviewed access, minutes and handovers           | **Open** | GO-1A-04: not met, GO-1B-07: not met, GO-1B-08: partly met, GO-1B-09: not met                              | President (1A): not signed. Secretary (1A): not signed. President (1B): not signed. Secretary (1B): not signed                       |
| A qualified person who did not build the portal reviewed it                      | **Open** | GO-1A-11: partly met, GO-1A-13: not started, GO-1B-10: not met                                             | Technical reviewer, independent of the developer (1A): not signed. Technical reviewer, independent of the developer (1B): not signed |
| No defect that blocks a release is open                                          | **Open** | GO-1A-02: partly met                                                                                       | No signature of its own                                                                                                              |
| A restore succeeded, on a server                                                 | **Open** | GO-1A-09: partly met                                                                                       | No signature of its own                                                                                                              |
| Privacy and each supplier are reviewed and decided                               | **Open** | GO-1A-05: not started, GO-1A-14: not started, GO-1A-15: not met, GO-1B-04: not started                     | No signature of its own                                                                                                              |
| Going back was practised on staging                                              | **Open** | GO-1A-12: partly met                                                                                       | No signature of its own                                                                                                              |
| Support and alerts reach a named person                                          | **Open** | GO-1A-10: partly met, GO-1A-16: not met                                                                    | No signature of its own                                                                                                              |
| The Board, or the person it names in writing, decides                            | **Open** | GO-1A-01: partly met, GO-1A-03: not met, GO-1A-17: partly met, GO-1B-01: not started, GO-1B-02: partly met | Board, or the person it names in writing (1A): not signed. Board, or the person it names in writing (1B): not signed                 |

## Open defects

None of them blocks a release by the [severities](uat.md) that the product lead uses. **A major one needs the written agreement of its owner and the technical reviewer.** For DEF-39-01 we ask the Board as well, because members can stay locked out.

| ID        | Severity | Problem                                                                                                                                                                                                                                                                                                                                                     | Risk accepted by |
| --------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| DEF-35-15 | Minor    | On phones a few buttons in lists sit on the left instead of under their text                                                                                                                                                                                                                                                                                | Not needed       |
| DEF-39-01 | Major    | A member who switched on two-step verification and lost both the phone and the backup codes stays locked out. The reset with two approvals is offered for staff and Board accounts only. Since 26 December 2026 the sign-in page sends members to Membership. The product lead decided that nothing else changes, so Membership can answer but cannot reset | Nobody yet       |
| DEF-39-03 | Minor    | On "Minutes and decisions" the button breaks the word "Download" over two lines on a screen of middle width                                                                                                                                                                                                                                                 | Not needed       |

Six more risks wait for the technical reviewer: P34-R1 to P34-R6 in the [security review](security-review-p34.md).

## Who signs what

One page for each person is in the [sign-off pack](release-sign-off.md). Signed papers stay outside this project. Here we note only the day and where the paper is kept.

| Release | Who                                              | Confirms                                                                     | Signed on  | Kept |
| ------- | ------------------------------------------------ | ---------------------------------------------------------------------------- | ---------- | ---- |
| 1A      | Membership Director                              | Joining, records, renewals, the import of members, and the pilot             | Not signed |      |
| 1A      | Finance Director                                 | Fees, payments, receipts, balances, reconciliation, and the January register | Not signed |      |
| 1A      | President                                        | Who may see and approve what, and access of staff and Board                  | Not signed |      |
| 1A      | Secretary                                        | Access of staff and Board, and how it is taken away                          | Not signed |      |
| 1A      | Technical reviewer, independent of the developer | Security, backups, monitoring, rollback and hosting                          | Not signed |      |
| 1A      | Board, or the person it names in writing         | The policies, the remaining risks, and the decision to release               | Not signed |      |
| 1B      | Education Director                               | Events, attendance, who qualifies, certificates and reports                  | Not signed |      |
| 1B      | Approvers of certificates, once ratified (D11)   | Who may approve a list, the words and the signatories                        | Not signed |      |
| 1B      | President                                        | Minutes, decisions, handovers and notices                                    | Not signed |      |
| 1B      | Secretary                                        | Minutes, decisions, handovers and notices                                    | Not signed |      |
| 1B      | Technical reviewer, independent of the developer | Security, private files, background work and Zoom                            | Not signed |      |
| 1B      | Board, or the person it names in writing         | The policies, the remaining risks, and the decision to release               | Not signed |      |
