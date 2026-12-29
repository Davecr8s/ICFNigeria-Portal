# 49. What the Administrator Control Dashboard may do

Status: accepted by the product lead. The pages, lists and pictures are built (records [50](0050-editing-the-pages.md) to [52](0052-articles-and-albums.md)), members and applications (records [53](0053-the-super-admin-and-members.md) and [54](0054-approving-for-an-absent-director.md)), and enquiries ([record 55](0055-enquiries-in-the-dashboard.md)). The part about members needs the President and the Secretary before real members are in the portal
Date: 28 December 2026

## Context

The first page of the dashboard exists since step W09 ([record 48](0048-global-footer-and-administrators.md)). Before it grows, three questions needed an answer. Today the super admin sees no member records and approves no applications, enquiries are erased once their email has gone, and the website has no editor.

## Decision

- **Members.** The super admin may see every member. They may approve an application only while the Membership Director is away. They may ask for a suspension, and the President confirms it. "Delete" closes and hides a record. It erases nothing.
- **Enquiries** are kept until somebody marks them as answered. Then their words are erased. This will replace the rule of [record 47](0047-website-pages-and-enquiries.md), which erases them once the email has gone.
- **Tiptap**, a free text editor, may be added for editing the pages. It is installed with the step that uses it.

## Consequences

- Until these parts are built, the role matrix, the erasing of enquiries and the draft of the privacy policy stay as they are, because they describe what the portal does today.
- Each part needs its own plan and approval, with the tables it adds. The rule "no content management system" in [record 46](0046-public-website.md) ends with the first of them.
- Keeping enquiries longer changes the draft of the privacy policy. The privacy lead looks at it (D21), also at what happens to an enquiry that nobody marks.
- How the portal knows that the Membership Director is away belongs in the plan. Events already have such a rule.
