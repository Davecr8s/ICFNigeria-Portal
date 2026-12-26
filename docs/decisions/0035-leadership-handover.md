# 35. Leadership handover, support access and recovery

Status: built as a draft. ICF Nigeria still has to ratify it (D15)
Date: 26 December 2026
Type: policy and architecture
Answers: GOV-06. Prepares D15, does not answer it
Changes: [decision 10](0010-access-control.md), which had no way to pass on an office in one step and no recovery when both offices are empty
Decided by: the product lead, with the P32 plan. The President, the Secretary and the Board have not confirmed it

**Decision, who agrees:** two people from two of these offices: President, Membership Director, Secretary. Neither may be the person who leaves or comes in. One asks, another approves.

| Situation                                        | Who asks                                          | Who approves        |
| ------------------------------------------------ | ------------------------------------------------- | ------------------- |
| Usual                                            | One of the three offices                          | Another of them     |
| Only one of the three is free                    | That one                                          | The super admin     |
| President and Secretary both gone                | The Membership Director, with a Board minute      | The super admin     |
| Super admin gone                                 | One of the three offices                          | Another of them     |
| Access must end now, before a successor is known | President or Secretary removes it in Staff access | Reviewed afterwards |

"Free" means that the person holds the office and has two-step verification. The super admin never asks and never acts alone.

**Decision, this is wider only for handovers:** the Membership Director takes part in handovers. Single grants, resets and removals in Staff access stay with the President and the Secretary.

**Decision, what is recorded:** who leaves, who comes in, the role, the first day, the reason, and where the approval is written down, with a private file if there is one. Then who agreed, in which office and when. None of it can be changed or deleted.

**Decision, what happens on the day:** all in one step, or nothing:

1. The old role ends. All sessions, unused links and delegations of that person end.
2. The new role starts. The new person has their own account and chooses their own password. Without two-step verification the role does not work.
3. Open applications, privacy requests, bank transfers and decisions of the person who left move to the new person. A case about the new person stays behind and is listed. Past actions keep the name of whoever did them.

The change does not wait for the new person to be ready, because a leaver must not keep access. An approved handover can be cancelled before its day by one of the three offices.

**Decision, never without an authoriser:** the portal refuses a handover after which nobody could authorise access.

**Decision, support access:** the super admin asks to read one member record, with a reason and 30, 60 or 120 minutes. The President, the Secretary or the Membership Director approves. It is read-only, without files, minutes or money. It ends by itself, and every view is recorded.

**Decision, switch:** `HANDOVER_MODE` is `closed`, `open` or `with_recovery`. Recovery has its own value, because the Board has not approved the procedure. Staging and production refuse to start with anything but `closed` until D15 is answered.

**Why:** a gap between an old and a new officer is where access is forgotten, or a password is passed on. Doing it in one step leaves no gap.

**Not solved in the portal:**

- If officers still hold their office on paper but cannot be reached, the portal does not see an empty office, so recovery stays shut.
- If all three offices and the super admin are gone, nobody can act. That needs the Board and whoever runs the server.
- Minutes keep the owner written on them. The new Secretary reads them all, because they belong to the office.

**Questions for the Board (D15):**

1. May the Membership Director take part in every handover, and ask for a recovery?
2. May the super admin be the second person when only one office is free?
3. Is support access of at most two hours right, and may each of the three offices approve it?
4. Who may act when officers still hold office but cannot be reached?

**Consequences:**

- A planned handover happens within a few minutes after midnight in Lagos, and only while the background worker runs. If it is late, the page says so.
- Giving somebody a case and ending their role wait for each other, so a case cannot slip to a person who is leaving.
- **To go back to P31:** set `HANDOVER_MODE` to `closed`, or revert the commit. The new tables stay, and the P31 build runs on them. Handovers already done stay done.
