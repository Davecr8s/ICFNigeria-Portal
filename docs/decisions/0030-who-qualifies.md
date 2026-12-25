# 30. Matching attendance and deciding who qualifies

Status: built as a draft. Closed on staging and production until ICF Nigeria answers D11
Date: 25 December 2026
Type: policy and architecture
Answers: EDU-06 and the first half of EDU-07. D11 stays open
Changes: the rule in [decision 29](0029-zoom-and-attendance.md) about when a report can be replaced
Decided by: the product lead, by approving the P28 plan. The policy defaults below belong to ICF Nigeria

**Decision, matching:** only an exact registration number of Zoom, or the exact registered email address, matches by itself. Everything else waits for Education: another or no address, a number and an address that disagree, a place that was given up, and an exact repeat. A similar name is a suggestion, never a match.
Education links the row to a registration, or says that the person came without registering, that it is not a person, or that it is a repeat. Each answer needs a reason and is kept. The report itself never changes. Nobody gets a member record by attending.

**Decision, counting:** overlapping joins count once, and the time between two joins does not count. Time is kept in seconds and never rounded up.

**Decision, not known:** while a row waits for an answer, the portal calls nobody absent or too short, because the row could be theirs.

**Decision, rules:** a rule has a name, a version, a minimum in minutes, and whether time outside the planned hours counts. A second person approves it. It never changes; another number is a new version. An event keeps the version that it took. Without an approved rule nobody qualifies.

**Decision, exceptions:** Education may ask for one, with a reason, for someone who attended too short. Without attendance there is none. The approver sees exceptions apart from the others. An exception belongs to one report and ends when that is replaced.

**Decision, lists:** Education sends the whole list once every row has an answer. The approver approves or returns it as a whole. Nobody approves a list that they had a hand in or are on, also when they registered as a guest with the address of their account. An approval issues nothing: certificates are P29.

**Decision, frozen while it counts:** while a list waits or is approved, its report, answers and exceptions cannot change. Education can withdraw a list that waits. An approved one stays. The database holds this too. Before, one judgement locked a report for good.

**Decision, no credit:** a result says that someone attended long enough. It says nothing about CCE.

**Defaults that ICF Nigeria must confirm (D11):**

| Question                                             | Default                                                   |
| ---------------------------------------------------- | --------------------------------------------------------- |
| Who approves a rule and a list                       | Membership Director                                       |
| Who stands in                                        | President, with a reason. The Membership Director is told |
| Does time before the start or after the end count    | No                                                        |
| Can someone qualify who attended without registering | No                                                        |
| How many minutes                                     | No default. It stays empty                                |

**Decision, switch:** `ELIGIBILITY_MODE` is off by default and needs `ATTENDANCE_MODE`. Staging and production refuse to start with it on.

**Why:** a name or a likely address is not proof of who someone is, and a wrong certificate is harder to take back than a late one.

**Consequences:**

- Education must answer every unclear row before a list can go out, also those of strangers.
- A rule from before P28 has no approval and cannot be used. Only sample data had one.
- An error in an approved list is corrected in P29, together with certificates.
- **To go back to P27:** switch `ELIGIBILITY_MODE` off. The older build also runs on the new tables, but cannot make a list there.
