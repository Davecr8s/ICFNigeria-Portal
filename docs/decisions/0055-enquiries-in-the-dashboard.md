# 55. Enquiries stay until somebody marks them

Status: accepted by the product lead for development on this computer (dashboard step A5). It opens on no server until the privacy lead has approved it (D21). Where it is open, it replaces the rule of [record 47](0047-website-pages-and-enquiries.md) that the words are erased once the email has gone
Date: 29 December 2026

## Context

What a visitor writes on the Contact page went to a mailbox and was then erased in the portal. Nobody could see whether it was answered. [Record 49](0049-what-the-dashboard-may-do.md) decided that enquiries are kept until they are marked as answered. The product lead then settled three points: how long the words stay, when to warn, and what happens to spam.

## Decision

- **The words stay until somebody marks the enquiry** as answered or as spam. Then name, email, telephone, subject and message are erased at once and for good. The day, the subject area, how it ended and who marked it stay.
- **The email still goes to the mailbox.** The page says whether it has gone. An enquiry that is marked before that is not emailed any more, and the page warns about it.
- **One new permission, `enquiry:handle`,** for the super admin only. Each enquiry that is opened is written to the audit history. Showing the list is not. The list shows name and subject, never the message or the telephone number.
- **Replying happens in the person's own email program.** The portal sends no answer and keeps none.
- **Spam is counted apart,** so the number of enquiries stays honest.
- **A warning after 14 days, and no erasing by itself.** The overview says how many wait longer. A limit after which the portal erases them waits for the privacy lead.
- **One setting, `ENQUIRIES_MODE`,** which staging and production refuse to open. While it is closed, the rule of record 47 applies. If the list was open and is closed again, the worker erases what the mailbox has already received.
- **The database keeps the rule too:** an enquiry cannot be marked without being erased, and not marked twice.

## Rejected

- **Answering from inside the portal.** It would keep more letters of strangers, and needs a sender that the privacy lead and ICF Nigeria have not agreed.
- **Keeping the words of spam** to recognise it later. It is personal data without a purpose.
- **Erasing after a fixed number of days now.** An enquiry that nobody has answered would disappear without anybody noticing.

## Consequences

- An enquiry that nobody marks stays for as long as nobody marks it. The privacy lead must settle a limit before this opens on a server.
- The mailbox has its own copy, and marking an enquiry does not erase that one.
- Backups keep the words until they expire.
- What somebody types into the search appears in the address of the page, and so in the history of their browser, as in the other lists of the portal.
