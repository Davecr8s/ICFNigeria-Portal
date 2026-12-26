# 33. Board minutes and the decision register

Status: built as a draft. Who approves, who reads and how long minutes are kept are not decided (D14)
Date: 25 December 2026
Type: policy and architecture
Answers: GOV-03 and GOV-04, as far as they can be without D14. D21 stays open
Adds to: [decision 9](0009-access-control.md) on who may open a private file
Changed by: [decision 34](0034-minutes-stand-ins.md), which names who approves when the President cannot
Decided by: the product lead, by approving the P31 plan. The Secretary, the President and the Board have not confirmed it

**Decision, who does what until D14:**

| Person                             | Minutes                                                                                                      | Decisions                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Secretary                          | Adds, corrects, sends, withdraws. Reads every version                                                        | Records, corrects, joins to an approval, downloads the register |
| President                          | Reads a version once it was sent. Approves or returns it, unless they helped to write any version of it      | Reads                                                           |
| Vice President, Board member       | Read the current approved version of a meeting that was opened to the Board, without its private attachments | Read a decision only while they can read the minutes it names   |
| Everyone else, the super admin too | Nothing                                                                                                      | Staff of the record that a decision is joined to: see below     |

**Decision, versions:** a save is always a new version, also for the title, the day and the owner. Approved versions stay readable for the Secretary and the President, whoever holds the office. The owner answers for the minutes and gets no access from it.

**Decision, opening to the Board:** minutes start as "Secretary and President only". Opening them is part of what the President approves. The Secretary or the President can close them at once, with a reason; a link that was already copied stops too. Opening again needs a new version and a new approval. One database function says which version the Board sees, and pages, search and downloads all ask it.

**Decision, where decisions come from:** only approved minutes. When minutes are corrected, the Board stops seeing the decisions that name the older version until the Secretary records their next version. Nothing moves to new minutes by itself.

**Decision, approvals made in the portal:** a list shows number, kind, office, result and day. It holds no name, evidence or reason. A decision can be joined to an answered application, fee schedule, event, event change or certificate list. Staff who may open that record see the decision's number, day and status, and a note written for them. They never see its summary or the minutes. Joining changes neither record.

**Decision, one download:** the decision register, for the Secretary, with a reason and a password and code from the last 10 minutes. The file says which rows the Board can read. Minutes have no export, no public address and no access for members.

**Decision, nothing is deleted:** the database refuses to change or delete minutes, attachments, closures and decisions, and refuses to remove the files of a meeting. Removing them needs an approved retention rule and a new decision record.

**Decision, what is recorded:** each list, search, opened record, download, refusal, change, approval, closure and export. A search records that words were used, not which ones. The President sees who opened the papers of a meeting and who was refused.

**Decision, switch:** `MINUTES_MODE` is `closed` by default. Closed, no minutes file opens for anyone, not even the person who added it. Staging and production refuse to start with it open until D14 and D21 are answered.

**Not built:** writing minutes in the portal, a printed stamp on a download, a stand-in for the President, access for one named person, a retention process, and agendas.

**Questions for the Board (D14):** who approves minutes, and who stands in for the President? Should Board members see all approved minutes, or only those opened to them? Does the super admin stay out? How long are minutes kept, and who approves a removal?

**Consequences:**

- While the President is away, or took the notes, nobody can approve.
- A file that somebody already downloaded cannot be called back.
- **To go back to P30:** set `MINUTES_MODE` to `closed`, or revert the commit. The new tables stay, and the P30 build runs on them.
