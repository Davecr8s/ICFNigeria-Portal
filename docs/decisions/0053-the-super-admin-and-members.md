# 53. The super admin and members

Status: accepted by the product lead for development on this computer (dashboard step A4). It opens on no server until the President and the Secretary have approved it (D15), and the Board has settled suspension and closing (D28)
Date: 29 December 2026

## Context

[Record 49](0049-what-the-dashboard-may-do.md) decided that the super admin may see every member and ask for a suspension that the President confirms, and that "delete" closes and hides. Until now the super admin saw no member at all, except a few facts under support access ([record 35](0035-leadership-handover.md)).

## Decision

- **Two new permissions**, for the super admin only: `member_record:oversee` and `member_record:request_end`. The permissions of Membership were not given away, so none of its pages opens.
- **Less than Membership sees.** Shown: name, Chapter ID, status and its history, period, ICF Global status and ID, verified credentials, email addresses, and one word on invoices. Not shown: phone, birthday, profile, documents, amounts, receipts, minutes, notes about evidence, and requests about anything but the status.
- **Each record that is opened is written to the audit history.** Showing the list is not.
- **They may ask for two steps:** suspend and close. The President decides on the same page as before, and the same rules hold. Lifting a suspension stays with the Membership Director.
- **"Delete" is closing.** The record leaves the list and stands only under the status Closed. A search says how many closed records match. Nothing is erased.
- **One setting, `MEMBER_OVERSIGHT_MODE`.** Staging refuses it too, unlike other draft rules, because the drafted role matrix gives this role no business approval.

## Rejected

- **Giving the super admin the permissions of Membership.** That would open documents, imports, account requests and exports as well.
- **Closing without the President.** The database refuses it, and one person could then end a membership.

## Consequences

- A closed membership cannot be opened again anywhere in the portal. The page says so before somebody asks. Whether it should be possible is part of D28.
- A pending record cannot be suspended or closed this way.
- A request waits as "held" if the person who asked is no longer the super admin.
- The account of the super admin is worth more to an attacker. Two-step verification stays required.
- Support access stays as it is. Once this is open on a server, it may no longer be needed.
- Applications: [record 54](0054-approving-for-an-absent-director.md).
