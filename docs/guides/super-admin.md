# Super admin handbook

> DRAFT. For the super admin (IT). Contacts and hours of support are not confirmed (D20). Work on the server is in the [technical handover](../handover/README.md).

You keep the portal running and help people. You see no money and no minutes, and you approve nothing in their place, with one exception: you may stand in for the Membership Director with events. Once the President and the Secretary have agreed, you will also see members and applications, and may approve an application while the Director is away.

## Your pages

| Page                            | What it is for                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Staff home                      | What waits for your decision                                                                                       |
| Background jobs                 | Work that the portal does by itself, and what failed                                                               |
| Audit history                   | Sign-ins, sessions and refused access                                                                              |
| Staff access                    | Approving a role or a reset for the President or the Secretary                                                     |
| Handovers                       | Second person when only one of the three offices is free                                                           |
| Support access                  | Asking to read a few facts of one member record                                                                    |
| Administrator Control Dashboard | First page after signing in at `/admin`: what waits, how things run, and the way to all of these                   |
| Change history                  | What you changed, and every change to the website                                                                  |
| Pages                           | Changing the words of the website                                                                                  |
| Content                         | Changing the questions, leaders, partners, homepage slides, shop, news and gallery                                 |
| Pictures                        | Adding, describing and erasing pictures for the website                                                            |
| Members                         | Every member, and asking the President to suspend or close a membership. Not open on a server yet                  |
| Applications                    | Every application that was sent, and approving one while the Membership Director is away. Not open on a server yet |
| Enquiries                       | What visitors wrote on the Contact page, and marking it as answered. Not open on a server yet                      |
| Page views                      | How often the public pages are opened, by day, page, device and source. Not open on a server yet                   |
| Preview                         | How a page looks with your draft                                                                                   |
| Event approvals                 | Standing in while the Membership Director is away                                                                  |

## Each day

1. Open **Background jobs**. Nothing should be under **Failed**, and nothing should wait long. What each message means: [failed jobs runbook](../runbooks/failed-jobs.md).
2. Look at the backup of last night: [backups](../runbooks/backups.md).
3. Read the alerts. Each says what to do first.

**Try again** needs a reason. It cannot send a message twice.

![Background jobs](pictures/super-admin-jobs.webp)

## Help a person

1. Ask what they see, word for word, and when it happened. Never ask for a password or a code. Never ask for a picture that shows somebody else's details.
2. Look in the table of the [support runbook](../runbooks/support.md). Most questions belong to a department, not to you.
3. Do you need the record? Open **Support access**, enter the Chapter ID or email address, a time and what it is for. Somebody from the three offices approves.
4. Read what you need. Every view is recorded. Choose the shortest time that will do.

You cannot open files, payments or minutes this way. If you believe that you need them, the case goes to the department.

![Asking to read a record](pictures/super-admin-support.webp)

## See a member, and ask to suspend or close

This part is not open on a server. The President and the Secretary must approve it first (D15), and the Board must settle who may suspend and close (D28).

1. Open **Members** in the dashboard. Search by name, email or Chapter ID, or choose a status.
2. Open a record only when you need it. Each one that you open is recorded.
3. Choose **Suspend this membership** or **Close this membership** and give the reason. The President reads it and decides. Until then nothing changes, and you can withdraw it.

- Not sure? Ask for a suspension. A closed membership cannot be opened again.
- A closed record leaves the list. You find it under the status **Closed**. Nothing is erased.
- To lift a suspension, ask the Membership Director.

## Approve an application while the Membership Director is away

This part is not open on a server either. The President and the Secretary must approve it first (D15), and the Board must confirm who approves applications (D10).

1. Open **Applications** in the dashboard and choose one. Each one that you open is recorded.
2. Read the answers, the possible duplicates and what Membership found on each document. You do not see the documents.
3. If the page asks, enter your password and code. That lasts ten minutes.
4. Write why you approve, and why the Membership Director cannot decide. Choose **Approve the application**. The Director gets a message at once.

- Use it only when the Director really is away. The portal cannot check that, and keeps your words.
- The page says **Not ready to approve**? Membership must check the documents first.
- You cannot decline or ask the applicant for something. Membership does that.
- An approval makes nobody a member. That needs a confirmed payment.

## Look after enquiries

This part is not open on a server. The privacy lead must approve it first (D21).

1. Open **Enquiries** in the dashboard. Those that wait come first, the oldest on top. Each one that you open is recorded.
2. **Reply by email** opens your own email program. The portal keeps no answer. The mailbox for enquiries has the message too, so agree with whoever reads it who answers.
3. Choose **Mark as answered** once it is. Advertising and nonsense: **Mark as spam**.

- Both erase the name, address, telephone number and words for good. Nobody can bring them back.
- The overview warns you when somebody has waited for more than 14 days. The portal erases nothing by itself.
- Never copy an enquiry into another list. If somebody asks what you hold about them, tell the privacy lead.

## See which pages are read

This part is not open on a server. The privacy lead must approve it first (D21).

1. Open **Page views** in the dashboard. Choose the last 7, 30 or 90 days.
2. Point at a day for its number, or open **Show each day as a table**.
3. Under **Most read pages**, choose a page to see only that one. **All pages** leads back.

- These are views, not people. Nobody can tell from them who read a page, and your own visits count too.
- **Directly** also holds visits from WhatsApp and email, because those do not say where somebody came from.
- Use them to compare weeks and pages. They are no exact number, and never proof of how many people ICF Nigeria reaches.

## Change the words of the website

1. Open **Pages** and choose one. The words of today are already there.
2. Write. Text from Word keeps its headings, lists and links with https; its colours and fonts go.
3. **Save draft** keeps your work. **Preview** shows the real page, also at the width of a phone. Visitors see neither.
4. **Publish** shows the words to everybody at once, on the page and in the search.
5. Something went wrong? Under **Earlier versions**, choose **Restore**, look at it, and publish.

Write only what ICF Nigeria has confirmed, above all days, places, names and fees. If the page says that it was changed in another window, copy your words, reload the page and put them in again.

## Change the lists and pictures of the website

1. Open **Content** and choose a list. **Edit** opens an entry, the arrows move it, and **Add** and **Remove** do what they say.
2. For a new picture, use **Choose a picture**, then **Add a new picture**. Say what it shows. Tick the box only if the people in it agree, and for a child a parent or guardian. It is ready after a short check.
3. **Save draft**, **Preview**, **Publish** and **Restore** work as for the pages.

- **Remove** takes an entry off the page. Earlier versions keep it. Its address then shows "Page not found".
- To erase a picture for good, take it off every published page. Then open **Pictures** and choose **Erase**. Backups keep it until they expire. If somebody no longer agrees to a picture, do both on the same day.
- Pictures under **Part of the website** can be taken off a page. Only the developer can erase them.
- A price is what visitors see. Nothing can be bought until payment is connected.

## Write news and make albums

1. Open **Content**, then **News & Articles** or **Gallery**. Choose one, or **Write a new article** or **Make a new album**.
2. For an article, fill in the title, category, day, short introduction, photograph and text. For an album, use **Add photographs**, mark several, and put them in order with the arrows.
3. **Preview** shows the article or album, and the list in which visitors find it.
4. **Publish**. Its address is made from the title now and stays the same, also when you change the title later. So read the title once more before you publish the first time.

- An article needs the name or office of who approved it at ICF Nigeria, and the day. Without both, the live website does not show it. Write them only after the approval was given. Ask again when you change the meaning.
- The day of an article sets its place. A day in the future does not hide it until then.
- **Take it off** hides an article or album from visitors at once and asks why. Nothing is deleted. **Publish** brings it back at the same address.

## Your approvals

- A role or a reset for the President or the Secretary: speak to the person yourself, by phone or face to face, on a number you already had.
- A handover: only when no other of the three offices is free. Check the minute that names the person.
- An event: only while the Membership Director is away. Say why. They get a message.

## Something looks like an attack

1. Look in **Audit history** for sign-ins that the person did not make.
2. Ask the President or the Secretary to **Remove access** at once.
3. Follow "An incident" in the [operations runbook](../runbooks/operations.md). Personal data involved: the privacy lead hears it at once.

![Audit history](pictures/super-admin-audit.webp)

## When you leave

Your access ends through **Handovers** like that of anybody else. Before that, go through the [inventory of accounts](../handover/accounts-and-owners.md) with the person who comes in. Nothing may depend on your own email address or phone.
