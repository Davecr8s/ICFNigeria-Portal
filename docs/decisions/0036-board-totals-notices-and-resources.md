# 36. Board totals, notices to members and member resources

Status: built as a draft. ICF Nigeria still has to ratify it (D21, D23, D24)
Date: 26 December 2026
Type: policy, architecture and scope
Answers: GOV-02 and MEM-19. Prepares D23 and D24, does not answer them
Changes: the scope. General notices to members were held out of the proposal's scope until a change decision; this is that decision
Decided by: the product lead, with the P33 plan. The Membership Director, the President, the Secretary and the Board have not confirmed it

**Decision, Board overview:** totals in four parts: Membership, Finance, Education and Governance. Each says what it counts and for which days. It is read-only, without a link to a record and without a download.

- A percentage about fewer than five people is not shown, because it would say something about those few. The Measures page follows the same rule for Board viewers.
- Governance shows how many handovers and decisions are open or late. Never a role, a name or a summary. The number of decisions also counts meetings that are not open to every Board member.
- Education figures come from the same function as the Education reports, so they cannot differ.

**Decision, notices to members:**

| Question             | Answer                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Who writes           | Membership Director or Membership support                                                                                               |
| Who approves         | President or Secretary, never somebody who worked on it                                                                                 |
| Who can get one      | Members by Chapter status: active, lapsed or pending. Never suspended or closed. Never "who has not paid": dues reminders already exist |
| What is approved     | These words, these statuses, these days, and about this many people                                                                     |
| When it goes out     | On approval, or from 8 in the morning in Lagos on a chosen day. The list of people is made again at that moment                         |
| When it stops itself | If over a tenth more people would get it than were approved. It goes back to its writers                                                |
| What the email says  | Only that a notice waits. Title and words are read after signing in                                                                     |
| Reminder             | One at most, only to people who have not opened it. "Opened" includes "marked as read"                                                  |
| Cancel               | Until it starts to go out. After that it cannot be changed, deleted or recalled                                                         |
| Same words again     | Refused for 30 days                                                                                                                     |

Each person is checked once more just before their email. Staff see how many got it and opened it, never who.

**Decision, no marketing:** notices are about membership, so they need no opt-in. News and promotion stay impossible until the privacy lead has approved the words for consent. No switch for optional messages was built.

**Decision, no duplicates:** renewals and events keep their own messages. Notices use the same queue, and one person gets one message for one notice, whatever is repeated.

**Decision, resources:** a PDF or a web address for members whose membership is current. The Membership Director or Membership support adds one. The Membership Director approves what support added; what the Director added needs the President or the Secretary. Members see no link until something is approved. The portal comes with no content.

**Decision, switches:** `NOTICES_MODE` is `closed`, `preview` or `open`. In `preview` every step is done except sending. Staging allows at most `preview`, and production only `closed`, until D21 and D24 are answered. `RESOURCES_MODE` is `closed` or `open`, and stays closed on staging and production until D23 is answered.

**Why:** the proposal promises the Board these totals (§7) and members their resources (§3). A message to many members cannot be taken back, so somebody else sees the exact words and the number of people first.

**Questions for ICF Nigeria:**

1. May the President or the Secretary approve notices, and may one person be enough? (D24)
2. Are these the right groups, and may lapsed and pending members be written to? (D21, D24)
3. Which documents belong in the list, who allowed their use, and who looks after them? (D23)

**Consequences:**

- Setting the switch to `closed` also stops emails that still wait. A notice that was already sent stays readable in the portal. Cancelling still works.
- A reminder that is more than two days late is not sent.
- Addresses that no longer work are not known until there is an email provider that reports them (D18).
- Notices need the background worker, and go out within a few minutes.
- **To go back to P32:** close both switches, or revert the commit. The two new tables stay, and the P32 build runs on them.
