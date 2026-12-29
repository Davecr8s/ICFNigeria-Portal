# 54. Approving an application for an absent Membership Director

Status: accepted by the product lead for development on this computer (dashboard step A4). It opens on no server until the President and the Secretary have approved it (D15), and the Board has confirmed who approves applications (D10)
Date: 29 December 2026

## Context

[Record 13](0013-application-review.md) gives the decision about an application to the Membership Director alone. [Record 49](0049-what-the-dashboard-may-do.md) decided that the super admin may see everyone, but approve only when the Membership Director is away. [Record 53](0053-the-super-admin-and-members.md) did the part about members.

## Decision

- **One new permission, `application:stand_in`,** for the super admin only. It opens the list of applications that were sent, one application, and approving. The permissions of Membership were not given away.
- **Less than Membership sees.** Shown: name, email, the answers needed to decide, possible duplicates, the kind of each document with what Membership found, and the history with its reasons. Not shown: phone, birthday, the documents and their names, messages from the applicant, earlier versions and drafts.
- **Each application that is opened is written to the audit history.** Showing the list is not.
- **Approving follows the rules of the Director:** complete answers, a finding for every document, checked duplicates, never the own application. It makes nobody a member.
- **Three things are added for the stand-in:** the reason why the Director is away, a password and code from the last ten minutes, and a message to the Director at once. Both reasons stay in the history of the application.
- **Approving only.** Declining, asking for information and checking documents stay with Membership.
- **The same setting as for members,** `MEMBER_OVERSIGHT_MODE`, which staging and production refuse to open.

## Rejected

- **Letting the portal judge whether the Director is away.** It has no calendar of absences. As with events, it keeps the words of the person who steps in.
- **Giving `application:decide` to the super admin.** That would allow declining too, and without a reason for stepping in.

## Consequences

- The Director learns of it afterwards and cannot undo it. A wrong approval still leads to no membership without payment.
- If nobody is the Membership Director, nobody gets the message. The page says so.
- Whoever holds both roles decides as the Director, on the page of Membership.
