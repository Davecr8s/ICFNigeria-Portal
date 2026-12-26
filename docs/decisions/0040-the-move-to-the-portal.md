# 40. The move to the portal

Status: accepted for the preparation and the rehearsal. The move itself is not approved
Date: 26 December 2026
Type: architecture and policy
Answers: the technical part of MIG-04, MIG-06 and OPS-06. Builds on decisions 14, 25, 26, 27 and 39
Decided by: the product lead, with the P38 plan

**Decision, four permissions:** adding the address, loading real records, inviting members and opening live payment are four steps. Each has its own items and its own signature in `tests/release/cutover.ts`. A Go of the release permits none of them.

**Decision, the lock stays:** in production the code refuses real members, earlier payments, balances and registers, and `HISTORY_MODE=open` stops the start. The runbook said that a setting would open this. That was wrong: it needs a change of the code. We keep it so. The change is written only after the Board has approved the import, is tried on staging, and is closed again after the day.

**Decision, invitations are closed too:** `INVITATIONS_MODE` is closed unless set, and staging and production refuse `open`. Before, a Membership Director could invite somebody before the totals were signed. The rule is on the server, for an invitation and for the offer to an existing account. Cancelling, and answering an invitation that was already sent, always work.

**Decision, no button for many:** people are invited one by one, in small groups. A mistake then reaches few.

**Decision, going back:** a restore as a whole is right only while nobody was invited, joined, applied or paid. `check:cutover -- back` counts this since the backup. The restore command itself does not ask, because it writes only into an empty place and is needed for practice.

**Decision, nothing twice:** once somebody uses Release 1A, `first` is refused, and `remaining` refuses by name each part that was added. Only a new Global report may repeat.

**Decision, who disappears:** a member who is not in the newest Master List stays. The portal did not say so before. `totals` now counts them and gives their record numbers, and the Membership Director decides.

**Rejected:** a page for the move in the portal. It would be used once, and the commands show the same to the two people who need it.

**Consequences:** staging cannot practise invitations until that change exists. `totals` prints record numbers, so its output belongs in the restricted place. **To go back to P37:** redeploy the previous build of portal and worker, and remove `INVITATIONS_MODE`. The database did not change.

**Changed by:** nothing yet.
