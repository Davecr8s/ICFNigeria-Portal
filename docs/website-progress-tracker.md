# Public website: progress

Only for W00 to W10. The portal keeps its own [log](implementation-log.md) and [requirements](requirements.md). The [plan](website-development-plan.md) describes the steps. Every step follows the [preservation policy](portal-preservation-policy.md).

| Step | Subject                                              | State                                                                             | Portal check                                                                   |
| ---- | ---------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| W00  | Preservation audit, checkpoint, baseline             | Done 27 December 2026: [audit](website/w00-audit.md)                              | Only papers added                                                              |
| W01  | Existing system audit and integration plan           | Done and approved 27 December 2026                                                | Only papers changed                                                            |
| W02  | Global header and navigation                         | Done and approved 27 December 2026                                                | Changes listed below. No portal check failed                                   |
| W03  | Website search                                       | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed                                   |
| W04  | Homepage hero and slider                             | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed                                   |
| W05  | Introduction and impact                              | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed                                   |
| W06  | Existing portal integration                          | Done 28 December 2026. The section stays; its look changed with the review of W07 | No function changed                                                            |
| W07  | News, ICW, membership steps and partners             | Done and approved 28 December 2026                                                | Two files changed, as approved. No portal check failed                         |
| W08  | Public inner pages                                   | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed after the corrections named there |
| W09  | Global footer, sign-in for administrators            | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed after the corrections named there |
| A1   | Dashboard: tabs, overview, change history            | Done and approved 28 December 2026                                                | Changes listed below. No portal check failed                                   |
| A2   | Dashboard: the page editor                           | Built 28 December 2026                                                            | Changes listed below. No portal check failed after the corrections named there |
| A3.1 | Dashboard: lists and pictures                        | Built 28 December 2026                                                            | Changes listed below. No portal check failed                                   |
| A3.2 | Dashboard: news, articles and albums                 | Built 29 December 2026                                                            | No file of the portal changed. No portal check failed                          |
| A4.1 | Dashboard: members                                   | Built 29 December 2026                                                            | Changes listed below. No portal check failed                                   |
| A4.2 | Dashboard: applications                              | Built 29 December 2026                                                            | Changes listed below. No portal check failed                                   |
| A5.1 | Dashboard: enquiries                                 | Built 29 December 2026                                                            | Changes listed below. No portal check failed because of it                     |
| A5.2 | Dashboard: page views                                | Built 29 December 2026                                                            | Changes listed below. No portal check failed after the corrections named there |
| W10  | Testing, SEO, accessibility and deployment readiness | Not started                                                                       |                                                                                |

## Approved changes to files of the portal

Each one gets a line here: the file, what changed, why, who approved it and when.

| File                                                                                                                                                                                                                                           | What may change                                                                                                                                                                                                                                                                 | Why                                                                                                    | Approved                                                                                                              | Used in         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------- |
| `src/app/routes.ts`                                                                                                                                                                                                                            | New lines for public pages in the list of open pages. Nothing else                                                                                                                                                                                                              | A test needs every page in the list (F1)                                                               | Product lead, 27 December 2026                                                                                        | W02: nine lines |
| Browser tests of the homepage                                                                                                                                                                                                                  | Only checks of the homepage, each explained, never weaker                                                                                                                                                                                                                       | The homepage will change (F3)                                                                          | Product lead, 27 December 2026                                                                                        | W02: two checks |
| Page files of `/join`, `/events` (2), `/support` and `legal-page.tsx`                                                                                                                                                                          | Only the frame around the page: `PageShell` becomes `WebsiteFrame`                                                                                                                                                                                                              | Website header on these pages (answer 1 of W01)                                                        | Product lead, 27 December 2026                                                                                        | W02             |
| Page files of `/sign-in`, `/activate` (2), `/forgot-password`, `/reset-password`, `/verify-email`, `/email-change`, `/events/place` and `not-found.tsx`                                                                                        | The same, only the frame                                                                                                                                                                                                                                                        | "Portal" beside the logo on `/sign-in` only (brief of W02). The old frame shows the word on every page | Product lead, 27 December 2026, at the review of W02. The plan of W01 had said that these pages keep the portal frame | W02             |
| `scripts/secret-shapes.ts`                                                                                                                                                                                                                     | The check for secrets lets exactly `info@icfnigeria.org` pass                                                                                                                                                                                                                   | The brief publishes this address in the header                                                         | Product lead, 27 December 2026, at the review of W02                                                                  | W02             |
| `src/app/routes.ts`                                                                                                                                                                                                                            | One line for `/search/results`                                                                                                                                                                                                                                                  | The list holds every address, and this one gives the results                                           | Product lead, 28 December 2026, with the plan of W03                                                                  | W03             |
| `src/app/joining-steps.tsx`                                                                                                                                                                                                                    | The word `export`                                                                                                                                                                                                                                                               | Search reads the three steps from the page itself instead of a copy                                    | Product lead, 28 December 2026, with the plan of W03                                                                  | W03             |
| `src/app/routes.ts`                                                                                                                                                                                                                            | Two more public addresses: `/news-and-articles/[address]` and `/international-coaching-week`                                                                                                                                                                                    | The list of open pages must name every page                                                            | Product lead, 28 December 2026, with the plan of W07                                                                  | W07             |
| `src/app/(portal)/application/form/step-forms.tsx`                                                                                                                                                                                             | The label of one field, now "ICF Global Identity Number (if applicable)"                                                                                                                                                                                                        | Answer to the question whether the form must ask for the ID                                            | Product lead, 28 December 2026                                                                                        | W07             |
| `src/app/routes.ts`                                                                                                                                                                                                                            | Four more public addresses: albums, items of the shop, its cart, and `/api/contact`                                                                                                                                                                                             | The list must name every address                                                                       | Product lead, 28 December 2026, with the plan of W08                                                                  | W08             |
| `src/app/sign-in/page.tsx`, `sign-in-form.tsx`, new `return-to.ts`, and `src/app/go/route.ts`                                                                                                                                                  | After signing in a person may arrive at the member directory. The page looks the same                                                                                                                                                                                           | The public directory page leads there                                                                  | Product lead, 28 December 2026, with the plan of W08                                                                  | W08             |
| `src/app/events/page.tsx` and `events/[id]/page.tsx`                                                                                                                                                                                           | The hero on top. Nothing else                                                                                                                                                                                                                                                   | Same top on every public page                                                                          | Product lead, 28 December 2026, with the plan of W08                                                                  | W08             |
| Schema `shared.ts`, migration 0030, `src/platform/messages` (4 files), `limits.ts`, `env.ts`, the examples of settings, `src/modules/notifications`, `src/app/api/contact`, `sample-data.ts`, `rehearse-operations.ts`, `playwright.config.ts` | One new table, a mailbox for enquiries, one new kind of email, one limit and the setting `CONTACT_EMAIL`                                                                                                                                                                        | The contact form                                                                                       | Product lead, 28 December 2026, with the plan of W08                                                                  | W08             |
| `src/proxy.ts`                                                                                                                                                                                                                                 | One line: the Contact page may show the Google map. Every other page keeps its policy                                                                                                                                                                                           | A map inside the page                                                                                  | Product lead, 28 December 2026, at the review of W08                                                                  | W08             |
| `src/app/privacy/words.ts` and its Word copy                                                                                                                                                                                                   | Three sentences: the Contact form, the map, and Google as a provider                                                                                                                                                                                                            | The draft must name what the website collects                                                          | Product lead, 28 December 2026, at the review of W08                                                                  | W08             |
| `src/ui/shell.tsx`                                                                                                                                                                                                                             | The colour of the footer, from dark blue to dark grey                                                                                                                                                                                                                           | One footer colour on all pages                                                                         | Product lead, 28 December 2026, with the plan of W09                                                                  | W09             |
| Page files of `/sign-in`, `/join`, `/forgot-password`, `/reset-password`, `/verify-email`, `/activate` (2), `/email-change` and `/events/place`                                                                                                | One word on the frame: these pages keep the small footer                                                                                                                                                                                                                        | The brief leaves them out of the global footer                                                         | Product lead, 28 December 2026, with the plan of W09                                                                  | W09             |
| `src/app/sign-in/sign-in-form.tsx`, `src/app/sign-out-button.tsx`, `src/ui/field.tsx`, `src/ui/icons.tsx`, `src/ui/color-pairs.ts`                                                                                                             | Options for the administrators' pages: other words, an eye, another page after signing out. Without them everything is as before                                                                                                                                                | One sign-in instead of two                                                                             | Product lead, 28 December 2026, with the plan of W09                                                                  | W09             |
| `src/app/routes.ts`                                                                                                                                                                                                                            | `/admin` and `/admin/dashboard`                                                                                                                                                                                                                                                 | The list must name every address                                                                       | Product lead, 28 December 2026, with the plan of W09                                                                  | W09             |
| `src/modules/governance` (2 files), `scripts/super-admin.ts`, `package.json`                                                                                                                                                                   | The command `npm run admin:setup`                                                                                                                                                                                                                                               | The super admin's account on this computer                                                             | Product lead, 28 December 2026, with the plan of W09                                                                  | W09             |
| `src/platform/permissions/policy.ts`                                                                                                                                                                                                           | One new permission, `enquiry_totals:view`, for the super admin                                                                                                                                                                                                                  | The number of enquiries on the overview                                                                | Product lead, 28 December 2026, with the plan of A1                                                                   | A1              |
| `src/modules/governance` (2 files), `src/modules/notifications` (2 files), `src/app/routes.ts`                                                                                                                                                 | Reading the change history and two kinds of totals, and one more address. The audit history of the portal shows what it showed                                                                                                                                                  | The numbers and the history of the dashboard                                                           | Product lead, 28 December 2026, with the plan of A1                                                                   | A1              |
| New `src/modules/website`, schema `website.ts`, migration 0031, `policy.ts`, `routes.ts`, `sample-data.ts`, `package.json`                                                                                                                     | Two new tables, two permissions for the super admin, two addresses, four packages of Tiptap. No line of the portal was removed                                                                                                                                                  | The page editor                                                                                        | Product lead, 28 December 2026, with the plan of A2                                                                   | A2              |
| `src/platform/files` (5 files), `src/worker/index.ts`, schema `website.ts`, migration 0032, `routes.ts`, `sample-data.ts`                                                                                                                      | One new kind of file, "Picture for the website", with its own size, check and access. The worker measures such a picture. One new table, two pages and two addresses. The rules of the other kinds are as before                                                                | Lists and pictures                                                                                     | Product lead, 28 December 2026, with the plan of A3                                                                   | A3.1            |
| `policy.ts`, `env.ts` and the examples of settings, `routes.ts`, `src/modules/identity` (6 files, 2 of them new), `playwright.config.ts`                                                                                                       | Two permissions for the super admin, one setting, one page. A request to suspend or close may come from the super admin. The search of members moved into a function of its own, with the same words                                                                            | Members                                                                                                | Product lead, 29 December 2026, with the plan of A4                                                                   | A4.1            |
| `src/modules/governance/access-queries.ts`                                                                                                                                                                                                     | The change history of the dashboard no longer hides a request that somebody made. The audit history of the portal is untouched                                                                                                                                                  | Found by a test of A4.1                                                                                | Part of the dashboard (A1). Reported with A4.1                                                                        | A4.1            |
| `src/app/(portal)/staff/status/page.tsx`                                                                                                                                                                                                       | One sentence: the Membership Director or the super admin asks                                                                                                                                                                                                                   | It was no longer true after A4.1                                                                       | Product lead, 29 December 2026                                                                                        | A4.2            |
| `policy.ts`, `routes.ts`, `kinds.ts`, `src/modules/membership` (4 files, 1 of them new), `application/messages.ts`, `staff/membership/review.tsx`                                                                                              | One permission and one page for the super admin, one message to the Membership Director, two reasons for a refusal. Reading and deciding became functions that both sides use, with the same rules. Words for findings are shared. What Membership sees and may do is as before | Applications                                                                                           | Product lead, 29 December 2026, with the plan of A4                                                                   | A4.2            |
| `activate/page.tsx`, `activate-form.tsx`, `forgot-password` (2 files), `privacy-note.tsx`, new `form-beside-photo.tsx`                                                                                                                         | Look only: a dark half with the form, and a photograph at half strength with two words beside it. The fields, their words, what is sent, the header and the footer are as before                                                                                                | Better presentation                                                                                    | Product lead, 29 December 2026                                                                                        | After A4.2      |
| Schema `shared.ts`, migration 0033, `policy.ts`, `routes.ts`, `env.ts` and the examples of settings, `deliver.ts`, `src/worker/index.ts`, `src/modules/notifications` (4 files, 1 of them new), `privacy/words.ts`, `playwright.config.ts`     | Two columns, one permission, one page and one setting. Where the list of enquiries is open, the words stay after the email has gone. Questions to support are erased as before. One sentence of the privacy draft                                                               | Enquiries                                                                                              | Product lead, 29 December 2026, with the plan of A5                                                                   |
| Schema `website.ts`, migration 0034, `policy.ts`, `routes.ts`, `env.ts` and the examples of settings, `src/modules/website` (2 files, 1 of them new), new `api/page-view`, `privacy/words.ts`, `sample-data.ts`, `playwright.config.ts`        | One table with daily totals, one permission, one page, one address and one setting. One sentence of the privacy draft. No page behind the sign-in counts anything                                                                                                               | Page views                                                                                             | Product lead, 29 December 2026, with the plan of A5                                                                   |

## Needed

- From the product lead: nothing open. The four questions of the plan were answered on 27 December 2026, all as suggested.
- From ICF Nigeria: confirmation of the scope, and the content in the [content register](content-migration-register.md).

## W01, 27 December 2026

Read: the parts of the project that the brief names, and 14 public pages and the page lists of icfnigeria.org. Written: the plan, the route register, the content register and this tracker, which was `docs/website/progress.md` before. Nothing was copied from the website. No code, test, setting or database changed.

Not checked: single articles, events and leaders' pages, how the website of today works behind its sign-in, its orders and its members' pages.

## W02, 27 December 2026

**Result:** a blue row and a white row that stay in view together, with the links, menus and order of the brief. Pictures: [homepage on a computer](website/w02/home-desktop.webp), [tablet](website/w02/home-tablet.webp) and [phone](website/w02/home-phone.webp); [inner page on a computer](website/w02/page-desktop.webp), [tablet](website/w02/page-tablet.webp) and [phone](website/w02/page-phone.webp).

**New:** `src/website` (header, menu, footer, frame, styles), `src/app/(website)` with nine pages that say only that they are being prepared, `tests/unit/website.test.ts` and `tests/e2e/website-header.spec.ts`. The homepage moved into the new folder with its words unchanged. No new package, setting, table or migration.

### Acceptance

| Asked for                   | Result                                                                                                                                                 | Shown by (`website-header.spec.ts` unless named)                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| All menu links              | Passed: text, order and address of each link, and each page of ours answers. The five social addresses are the ones in the brief. They were not opened | "the blue row", "the main menu"; `entry.spec.ts`, "every internal link" |
| Both rows stay in view      | Passed at nine widths from 1920 to 320 pixels, on `/` and `/sign-in`                                                                                   | "both rows stay in view"                                                |
| Menus by mouse              | Passed                                                                                                                                                 | "a menu opens by mouse"                                                 |
| Menus by keyboard           | Passed in Chromium. In Safari's engine Tab skips links, see "Not checked"                                                                              | "a menu works by keyboard alone"                                        |
| Menus by touch              | Passed with simulated touch                                                                                                                            | "the phone menu works by touch"                                         |
| "Portal" on `/sign-in` only | Passed: absent on 23 other addresses for visitors. Signed-in pages keep it, with the header of the portal                                              | "the word Portal", "signed-in pages keep"                               |
| Signing in still works      | Passed: all browser and database tests of signing in, codes, passwords and activation                                                                  | Full run below                                                          |
| `/#how-to-join` not hidden  | Passed at nine widths                                                                                                                                  | "both rows stay in view"                                                |

### Checks beside the baseline

| Check                                               | W00           | W02                                                                    |
| --------------------------------------------------- | ------------- | ---------------------------------------------------------------------- |
| Unit tests                                          | 989           | 994                                                                    |
| Database tests                                      | 987           | 987                                                                    |
| Browser tests, Chromium                             | 201           | 216                                                                    |
| Browser tests, Safari's engine                      | 25, 1 skipped | 27, 1 skipped                                                          |
| Header tests in Safari's engine                     | -             | 10 of 11 passed. The other needs Tab to reach links, see "Not checked" |
| Formatting, lint, types, build, secrets, migrations | Clean         | Clean                                                                  |
| Staging rehearsal                                   | Not run       | Passed                                                                 |

**The first full run had failures, both corrected:** two unit tests of the legal pages could not draw the new frame, and the check for secrets reported the email address of the header. Afterwards the unit tests, the check for secrets, formatting, lint, types, the build and the header tests ran again. The database tests and the other browser tests did not, because no program code changed after them.

**Rules broken on purpose:** 11. Tests noticed 10 at once. One was missed: closing a menu by a press elsewhere. That test now also presses where nothing can take the keyboard, and it notices.

### Comparison with the portal

Command 1 of the policy lists 16 files: the 14 page files and `routes.ts` from the table above, and `scripts/secret-shapes.ts`. Each page file changed only in the import and the two tags of the frame. Signing in, sessions, roles, database, `src/platform`, `src/modules` and `src/ui` did not change.

Command 2 lists four tests of the portal:

| Test                   | Change                                                                                                         | Why                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `entry.spec.ts`        | Finds the first menu button. Without scripts it now also opens a group and one of its pages before it signs in | The menu has groups now. It checks more than before                    |
| `pages.spec.ts`        | Two pages added                                                                                                | New pages                                                              |
| `public-pages.test.ts` | Replaces the new frame instead of the old one while it reads the legal pages                                   | The frame has another name. What it expects is the same                |
| `operations.test.ts`   | One test added                                                                                                 | Only the one address passes. Others at the same domain are still found |

### To know

- Menus open by click, touch or keyboard, not by hovering, so they work the same everywhere.
- On a screen lower than 400 pixels, such as a phone held sideways, the header scrolls away to leave room to read.
- The page for an unexpected error keeps the header of the portal.
- The footer is still the one of the portal, until W09.

### Not checked

A real phone, a screen reader used by a person, Firefox, and the social pages themselves. In Safari, Tab reaches links only if the user's settings allow it, on every website. So the keyboard test of the menu does not pass there: the menu opens, Escape closes it, but Tab moves past its links.

## W03, 28 December 2026

**Result:** the search icon opens a panel below the header on the same page, with results while somebody types. `/search` shows every result and works without scripts. Pictures: results on a [computer](website/w03/results-desktop.webp), [tablet](website/w03/results-tablet.webp) and [phone](website/w03/results-phone.webp); [nothing found](website/w03/nothing-desktop.webp); [the search page](website/w03/page-desktop.webp).

**New:** `src/website/search`, `/search/results`, and three test files named `website-search`. No new package, setting, table or migration.

### What it searches

`src/website/search/content.ts` lists every source by name. Nothing else can become a result.

| Content of the brief                                                   | Today                                                                                             |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Homepage, joining, applying, activating, signing in                    | Found                                                                                             |
| Support                                                                | Every question and answer                                                                         |
| Public events                                                          | The list that `/events` shows to everybody, read at each search                                   |
| Terms, privacy                                                         | Every section, marked "Draft". In production nothing of them until ICF Nigeria approves the words |
| ICF Nigeria, leadership, directory, news, gallery, shop, FAQs, contact | By title and a few other names, marked "In preparation"                                           |
| Membership benefits                                                    | Nothing. No approved words exist                                                                  |

A test fails when a page gets its words and its entry here does not follow.

### Searches that were tried

| Typed                          | First result                                           |
| ------------------------------ | ------------------------------------------------------ |
| "How to join"                  | How to join, on the homepage                           |
| "membership"                   | Apply for Membership                                   |
| "RECEIPT", "receip", "reciept" | I paid, but there is no receipt (Support)              |
| "log in"                       | Sign In                                                |
| "lost my phone"                | I lost the phone with my codes (Support)               |
| "delete my account"            | Data correction and deletion requests (Privacy, draft) |
| "find a coach"                 | Membership Directory, in preparation                   |
| "xyzzy", "??", "Ada Example"   | None, with the message of the brief                    |

### Acceptance

| Asked for                                                                       | Result                                                                                                                                                               | Shown by                                                    |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Opens in the page, ready to type, closes in three ways                          | Passed                                                                                                                                                               | `website-search.spec.ts`, "the icon opens", "search closes" |
| Exact titles first, then keywords and content; capitals, variations, half words | Passed                                                                                                                                                               | `website-search.test.ts` (unit), "what search finds"        |
| Title, description, category, link                                              | Passed. Each result leads to a page and place that exist and that everybody may open                                                                                 | the same, "what search may find"                            |
| Loading                                                                         | Passed. A phone gets one photograph of the slider with the page, 10 to 26 KB. Each other one comes three seconds before its turn. Nothing moves while the page loads |
| Waits for a pause, cancels old requests                                         | Passed: 250 milliseconds, and an old answer never replaces a new one                                                                                                 | the same, "typing asks once"                                |
| Keyboard and screen reader messages                                             | Passed: arrow keys, Enter, Escape, visible outline, and places for messages that exist before the message                                                            | the same, "by keyboard alone"                               |
| Computer, tablet, phone                                                         | Passed at seven sizes, and with simulated touch                                                                                                                      | the same, "the panel fits", "by touch"                      |
| Private data stays private                                                      | Passed, see below                                                                                                                                                    | `website-search.test.ts` (database)                         |

### Private data

- Invented records were made of each kind: account, member, profile, Chapter ID, application, payer, invoice, minutes, support question, audit entry, attendance and certificate. Their exact words, and the first letters of them, gave no result, no count and no hint to a visitor, a member, an administrator and the President.
- Draft events, waiting events, events for members, past events and joining links were not found either.
- During a search the database gets one question. It reads only the tables of events and places, where it counts the places taken.
- Search never reads a cookie. An administrator and a visitor get the same answer, letter for letter.
- What people type is not kept or logged by the portal. On `/search` the words are in the address. The settings for the server leave that part out of its log.

### Checks beside the baseline

| Check                                   | W00            | W02            | W03            |
| --------------------------------------- | -------------- | -------------- | -------------- |
| Unit tests                              | 989            | 994            | 1,023          |
| Database tests                          | 987            | 987            | 994            |
| Browser tests                           | 226, 1 skipped | 243, 1 skipped | 257, 1 skipped |
| Formatting, lint, types, build, secrets | Clean          | Clean          | Clean          |

The header and search tests also ran in Safari's engine at computer size: 21 of 22 passed. The other is the keyboard test of the menu from W02, for the same reason as there. The keyboard test of search passes, because the arrow keys reach every result.

**The first full run had two database failures, both caused by the new test.** It left an application with an invented reference and an event without decisions, and two tests of the portal look at all rows. The new test now uses the real steps. The tests of the portal did not change, and all database tests ran again.

**Rules broken on purpose:** 14, among them names of members in the results, drafts in production, no limit, no cancelling, and a panel that does not close. Tests noticed all of them.

### Comparison with the portal

Beside the files of W02, command 1 of the policy lists only `src/app/joining-steps.tsx` (one word) and one more line in `src/app/routes.ts`. Command 2 lists two more changes to tests of the portal: `guides.test.ts` leaves out the name in brackets of the website folder when it compares addresses with `docs/contracts.md`, as `routes.test.ts` does already, and `pages.spec.ts` opens one more page.

The website's own rule "reads nothing of the portal" has three named exceptions, for two files: the list of public events, the database connection for it, and the function that tells networks apart for the limit. A second test holds them to that.

### To know

- On phones the search icon now stands to the right of "Menu", at the far end as on a computer.
- A draft or a page in preparation comes after pages that people can use, unless the title is exact.
- One network may search 120 times a minute. The count is kept in memory only.
- Whatever staff write into a public event can be found by everybody, as on `/events`.
- "Frequently asked questions" leads to a page in preparation, so the message also names Support.

### Not checked

A real phone, a screen reader used by a person, and Firefox.

### New look of the search, 28 December 2026

Asked for by the product lead after W03. Only `src/website/search/search-box.tsx`, `src/website/website.css` and the tests of the search changed. No file of the portal did.

- The icon is white on a circle in the brand blue (`#2B379B`), and darker while search is open.
- The panel is 400 pixels high, or what is left of a lower screen, in dark grey (`#24272B`) at 80 percent, so the page shows through.
- The field stands in the middle of the panel with its words in the middle. The field and its outline are dark (`#0F1729`) at 50 percent. The words are "What are you looking for? Search all of icfnigeria.org", on two lines on a phone.
- The field is up to 1,382 pixels wide. A narrower screen gives it the whole width between the side margins.
- The words are soft white, with a contrast of at least 7 to 1. The dark outline is quiet by request: the white text cursor also shows where the keyboard is.
- Answers stand on a solid white card, because words straight on the panel would be hard to read. On a computer it opens below the field, which does not move. On a phone and a tablet the field moves up, to leave room above the keyboard of the phone.

Pictures: [computer](website/w03/open-desktop.webp), [tablet](website/w03/open-tablet.webp) and [phone](website/w03/open-phone.webp).

**Checks:** 1,023 unit tests passed. All browser tests ran again: 258 passed, 1 skipped, none failed. The search tests passed in Safari's engine too. Formatting, lint, types, build and secrets were clean. The database tests did not run again, because nothing they check changed.

**White field, 28 December 2026.** The field where people type is now solid white with dark words, so that it stands out from the dark panel, which stays as it is. All 12 browser tests of the search passed.

## W04, 28 December 2026

**Result:** five slides as wide as the screen, 700 pixels high on a computer, 500 on a tablet and 200 on a phone, directly below the header. The section of the portal stands below them, looking as before. The whole homepage on a [computer](website/w04/page-desktop.webp), [tablet](website/w04/page-tablet.webp) and [phone](website/w04/page-phone.webp).

| Slide                   | Computer                                                                        | Tablet                                 | Phone                                 | Leads to                      |
| ----------------------- | ------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------- | ----------------------------- |
| 1 Empowering Coaches.   | [1440](website/w04/slide-1-desktop.webp), [1920](website/w04/slide-1-wide.webp) | [768](website/w04/slide-1-tablet.webp) | [390](website/w04/slide-1-phone.webp) | `/about`, in preparation      |
| 2 Great Coaching Starts | [1440](website/w04/slide-2-desktop.webp), [1920](website/w04/slide-2-wide.webp) | [768](website/w04/slide-2-tablet.webp) | [390](website/w04/slide-2-phone.webp) | `/#how-to-join`               |
| 3 Learn More.           | [1440](website/w04/slide-3-desktop.webp), [1920](website/w04/slide-3-wide.webp) | [768](website/w04/slide-3-tablet.webp) | [390](website/w04/slide-3-phone.webp) | `/events`                     |
| 4 Leadership That       | [1440](website/w04/slide-4-desktop.webp), [1920](website/w04/slide-4-wide.webp) | [768](website/w04/slide-4-tablet.webp) | [390](website/w04/slide-4-phone.webp) | `/leadership`, in preparation |
| 5 Find Your Coaching    | [1440](website/w04/slide-5-desktop.webp), [1920](website/w04/slide-5-wide.webp) | [768](website/w04/slide-5-tablet.webp) | [390](website/w04/slide-5-phone.webp) | `/join`                       |

**New:** `src/website/hero`, `public/hero/website` and `website-hero.spec.ts`. **Changed:** the homepage, `website.css`, and `hero-photos.tsx`, where the photographs of the section now load after the first slide. No new package, setting, table or migration.

### Photographs

- The slides use the whole photographs of 1800 by 1500 pixels that the section below uses already, drawn as wide as the screen. A higher slider shows more of a photograph and enlarges nothing. `public/hero/website` holds copies for browsers that cannot show the lighter format. The files in `images/` did not change.
- **All five need a larger source for screens wider than about 1800 pixels, and for very sharp ones.** Nothing breaks there, the picture gets softer. Best: 3840 by 3200 pixels, the same shape as now, with the people in the right half.
- On a computer the people on the left stand partly behind the blue and the words.
- The people are generated. Descriptions name the scene only.

### Changes after the first review, 28 December 2026

The product lead saw the first version, 500 pixels high everywhere, and asked for these:

- 700, 500 and 200 pixels, with more of each photograph and without zooming.
- The slides start by themselves, go on under the pointer and after somebody chose one. The play button is gone. The speed stays.
- The arrows stand at the two sides.
- Slide 4 no longer says "Illustrative photograph" beside "Meet Our Leadership".

What follows from that:

- **On a phone the paragraph is not shown**, because 200 pixels have no room for it. Screen readers still read it.
- **Slide 4:** nothing on the slide says that its people are generated. Whoever approves the website for publishing should know this, because the words speak of the real leadership.
- **Accessibility:** WCAG 2.2.2 (level A) asks for a way to pause what moves by itself for more than five seconds. Without the button only keyboard users have one, because the slides wait while the keyboard is on them. For people whose device asks for less movement the slides stand still. For everybody else the rule is not met. W10 must record this or bring a small button back.

### Acceptance

All in `website-hero.spec.ts`, except where another file is named.

| Asked for                                                     | Result                                                                                                                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 700, 500 and 200 pixels, edge to edge, no stretching, no zoom | Passed at eight widths from 320 to 2560, for every slide. Only somebody who enlarges the text gets a higher slider, so that no word is cut off                  |
| Words, links and destinations of the brief                    | Passed. Each link was opened. Addresses that ICF Nigeria sets for joining and events go first (`website.test.ts`)                                               |
| Slides by itself every seven seconds, begins again            | Passed. The crossfade was looked at, not measured                                                                                                               |
| Goes on under the pointer                                     | Passed. It waits for the keyboard, an open menu, open search, another browser tab, and when the slider is out of view. The browser tab was not tested           |
| Arrows at the sides, markers, swipe                           | Passed. A chosen slide gets its seven seconds, then the slides go on. Swiping was simulated                                                                     |
| Less movement                                                 | Passed: stands still, without fading                                                                                                                            |
| Readable words                                                | Passed at eight widths with a white photograph behind them: 4.5 to 1, large letters and buttons 3 to 1                                                          |
| Loading                                                       | Passed. A phone gets one photograph of the slider, 32 KB, with the page. Each other one comes three seconds before its turn. Nothing moves while the page loads |
| Few redraws                                                   | While the slider waits, nothing is drawn again. By design, not measured                                                                                         |
| Without scripts                                               | Passed: first slide and its link, without dead buttons                                                                                                          |

### Checks beside the baseline

| Check                                   | W00            | W03            | W04            |
| --------------------------------------- | -------------- | -------------- | -------------- |
| Unit tests                              | 989            | 1,023          | 1,024          |
| Database tests                          | 987            | 994            | 994            |
| Browser tests                           | 226, 1 skipped | 258, 1 skipped | 290, 1 skipped |
| Formatting, lint, types, build, secrets | Clean          | Clean          | Clean          |

In Safari's engine at computer size 51 of the header, search and slider tests passed, 3 were skipped and 1 failed: the keyboard test of the menu, for the reason given in W02. The three that were skipped measure things that this engine on Windows cannot do: two need AVIF pictures, one measures movement of the page.

**The database tests ran with the first version** and not again, because the changes after the review touch only the slider.

**Rules broken on purpose:** 12 in the first version and 6 in the second, among them stopping under the pointer, no fresh seven seconds after a choice, all photographs at once, a weaker blue and stretched pictures. Tests noticed all of them.

**Found and corrected while building:** the slide that was fading out could still be reached by keyboard and screen reader for almost a second; the words came late for people who ask for less movement; a long word in very large letters left the screen of a phone; a button in doubled letters left a small phone.

### Comparison with the portal

Command 1 of the policy lists the same 17 files as after W03, and none of them changed in W04. Command 2 adds one change: in `entry.spec.ts` two tests of what a phone downloads from the homepage now also name the size that the first slide needs. They still name every file.

### To know

- The name of the page for screen readers is "ICF Nigeria". "Connect with your coaching community." looks the same and is now a heading of the second level.
- The same five photographs appear in the slider and in the section below. W06 can decide about that.
- Slide 5 says "ICF Nigeria Charter Chapter" as the brief does. The logo says "Nigeria Chapter". ICF Nigeria should confirm the name.

### Not checked

A real phone, a real finger, a screen reader used by a person, Firefox, and Safari itself.

## W05, 28 December 2026

**Result:** two sections between the slides and the section of the portal. "About ICF Nigeria" is light, with a tall photograph beside the text. "Our Impact" is dark, with a photograph that runs to the right edge and three areas in one row below it. The whole homepage on a [computer](website/w05/page-desktop.webp), [wide screen](website/w05/page-wide.webp), [tablet](website/w05/page-tablet.webp) and [phone](website/w05/page-phone.webp).

**New:** `src/website/home`, six pictures in `public/hero/website` and `website-home.spec.ts`. **Changed:** the homepage and the list of what search finds. No new package, setting, colour, table or migration, and no script for the visitor.

### Changes after the first review, 28 December 2026

Asked for by the product lead, who approved the commit with them:

- The headline "A coaching community that empowers you to thrive" stands below the first paragraph, at half its size: 36 pixels on a computer. On a phone half would be smaller than the text around it, so it is 24 pixels there.
- "About ICF Nigeria" stands on the top left corner of the photograph, on the darker blue of the header and footer (`#1F2873`).
- No space between the photograph of "Our Impact" and the three areas. The areas stand in one row, with vertical lines at half strength and their words below each name. The names have half their size, 18 pixels. On a phone they stand below each other with horizontal lines.

### Changes after the second review, 28 December 2026

- The headline "A coaching community that empowers you to thrive" stands above the first paragraph.
- The photograph carries "Welcome to ICF Nigeria Chapter". Search shows the section under this name and still finds it by "About ICF Nigeria".
- Half the space after the slides and after the button "Discover ICF Nigeria": 64 pixels on a computer, 48 on a tablet, 32 on a phone.
- The headlines of the slides are 30% larger from 1024 pixels: 73 pixels instead of 56 on most computers. Tablets and phones keep theirs. The blue behind the words reaches further to the right, because the end of the longest line would have been hard to read on a bright photograph. The test of this checked only slide 4 and now checks slide 1 too.

### Acceptance

All in `website-home.spec.ts`, except where another file is named.

| Asked for                           | Result                                                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Words of the brief                  | Passed, letter for letter. The names of the three areas are written "Personal Growth", not in capitals                                                                                            |
| Nothing invented                    | Passed: no figure, quote, count or accreditation                                                                                                                                                  |
| Links                               | Passed. All three were opened: `/about`, `/membership-directory`, `/faqs`. **All three are still in preparation**, until W08                                                                      |
| Different from each other, no cards | Looked at. The row, its lines and the place of the label are tested                                                                                                                               |
| Fits every screen                   | Passed at seven widths from 320 to 2560: words apart from photographs, nothing stretched or drawn larger than it is. Also with letters of double size on a phone                                  |
| Accessible                          | Passed: headings in order, approved colours, visible outline for the keyboard, descriptions of the photographs                                                                                    |
| Photographs                         | Passed: marked to load late, and nothing moves when they arrive. A phone gets files made for phones (`entry.spec.ts`). Chrome fetched them soon after the page all the same, about 53 KB for both |
| Search                              | Passed: finds both sections and leads to them                                                                                                                                                     |

### Checks beside the baseline

| Check                                   | W00            | W04            | W05            |
| --------------------------------------- | -------------- | -------------- | -------------- |
| Unit tests                              | 989            | 1,024          | 1,024          |
| Database tests                          | 987            | 994            | 994            |
| Browser tests                           | 226, 1 skipped | 290, 1 skipped | 319, 1 skipped |
| Formatting, lint, types, build, secrets | Clean          | Clean          | Clean          |

The numbers are from the last full runs. Unit and browser tests ran after the changes above, the database tests before them: the changes touch only the slides and the two sections.

Two tests had to be corrected on the way:

- The slider's test of downloads counted every photograph of the page and met the two new ones. It now counts those of the slides, and `entry.spec.ts` names all the others.
- "A member moves their sign-in to a new email" in `identity.spec.ts` failed now and then, once in the full run and once in four repeats. The portal was right: it limits sign-ins from one network address within a few seconds, and tests that run side by side shared one address. The test now has its own address, as other test files already do. Its checks are the same. It then passed 12 times out of 12.

In Safari's engine 79 website tests passed, 4 were skipped, and the known keyboard test of the menu failed, as in W02. One of the 79 failed at first, because that engine rounds a letter size in another way. It now compares to a hundredth of a pixel, and passed when it ran again.

**Rules broken on purpose:** 7, among them an invented success rate, a wrong link, a stretched photograph and another colour. Tests noticed all of them.

### Comparison with the portal

Command 1 of the policy lists the same 17 files as after W03, and none of them changed in W05. Command 2: the two tests in `entry.spec.ts` of what a phone downloads name the two new photographs too. The slide must still come first; the others may come in any order. The test in `identity.spec.ts` got its own network address, as explained above.

### To know

- The library has five photographs, and all are in the slides. These two are other cuts of slides 1 and 2, and the first one also stands in the section of the portal. New photographs, about 2400 pixels on the longer side, would be better.
- "Explore Our Coaching Community" leads to the page about the directory. Only members can open the directory itself.
- ICF Nigeria approves the words before publishing: they say in general what coaching does, and use the name "Charter Chapter".

### Not checked

A real phone, a screen reader used by a person, Firefox, and Safari itself.

## W07, 28 December 2026

**Result:** three parts below the section of the portal: news beside International Coaching Week, four steps to membership, and a moving strip of partner logos. New pages: the list of articles, one page for each article, and `/international-coaching-week`. The homepage on a [computer](website/w07/home-desktop.webp), [tablet](website/w07/home-tablet.webp) and [phone](website/w07/home-phone.webp); the [list of articles](website/w07/news-desktop.webp).

**New:** `src/website/news`, `src/website/partners`, `home/coaching-week.tsx`, `home/journey.tsx`, `picture.tsx`, `draft.tsx`, `public/images`, `website-news.test.ts` and `website-community.spec.ts`. **Changed:** the homepage, the page of the news, search, `website.css` and `src/app/routes.ts`. No new package, setting, table or migration.

### Decisions and changes at the review, 28 December 2026

The product lead reported these decisions of ICF Nigeria:

- **Approved:** the eight articles, their photographs, and the 17 logos, with the agreement of each partner. They are no drafts any more and would show in production. The written approvals themselves are not in this project.
- **17 sponsors:** two articles said "15 corporate sponsors" and "275% growth" from 4 sponsors. They now say 17, and 325%, which fits 17.
- **Income and surplus** stay in the article on milestones.
- **Conference: 11 May 2027, Eko Convention Center** is confirmed and stands in the feature and on its page.
- **ICF Global ID:** it stays "if applicable". The application form accepts an application without one, as before, and now calls the field "ICF Global Identity Number (if applicable)" instead of "ICF Global ID (optional)". Only this label changed.

Changes to the look:

- **Section of the portal:** light grey over the whole width. "How to join" became "ICF Portal - How to join", in capitals, white on blue, on the top right corner of the photograph. The three steps follow the photograph without space. The note on the Global ID stands beside the button. `/#how-to-join` leads to the photograph and the steps below it.
- **Four steps:** no button and no note, less space below the icons and at the end.
- **Partners:** only the logos, with less space above and below. They are 30% smaller than at first, and grey. The one under the pointer or the keyboard shows its colours. The heading remains for people who listen to the page.
- **The button "Pause logos" is gone.** The strip still waits for the pointer, the keyboard and a finger, and stands still for people who ask for less movement. WCAG 2.2.2 asks for a way to stop it, as for the slides. Look at both before publishing.

### How content is kept

- **Articles:** one file each in `src/website/news/articles`, and its name in `articles.ts`. The homepage, the list and search follow by themselves once the website is published again. Staff cannot do this in a browser: that needs a table and its own approval.
- **International Coaching Week:** words, picture and link stand together in `coaching-week.tsx`.
- **Partners:** `partners.ts` holds name, logo, description, address, year, order and state. The homepage shows the partners of one year, 2026. Nobody becomes a partner of 2027 by itself.
- **Drafts:** an article without an approval is marked "Draft, not approved" here and on staging, and production leaves it out. The same holds for the logos as a group. Each approval names who gave it and on what day.

### Where it comes from

Read on icfnigeria.org on 28 December 2026.

- **Eight of 13 articles**, word for word except for the number of sponsors, with the day the website gives. Not taken: four older pieces by members, one with a picture from a film, and a notice about the week of 2025. Galleries inside two articles were left out, and the last line of the article on Henley, which held the email address of its library.
- **Authors:** the website names a technical account. Two articles name their author in their address, two are signed by the Governing Board. The others show no author.
- **17 logos**, each stood there four or five times. No SVG exists. They were cut to their edges and made smaller, without a change of colour. Seven link to a website that was opened and compared with the logo: Deekay, Empire Leadership, Heirs Technologies, MeritAbode, Beta Glass, TeKnowledge and Huawei. The other ten have no link.

### The four steps

The brief proposed an ICF Global ID, then payment to ICF Global, then application and payment, then admission. The portal asks for no Global ID, and nobody pays before approval. The product lead approved these words instead: create an account, apply, get approved and then pay, get onboarded. A test compares them with the rules of the application form. The three steps of the portal stay above, so the homepage explains joining twice.

### Acceptance

| Asked for                                                         | Result                                                                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Two columns, 60 to 40, below each other on small screens          | Passed at six widths from 320 to 2560                                        |
| Newest article first, new ones by themselves                      | Passed, also with an invented newer one                                      |
| Links                                                             | Passed: every article, the list and the week                                 |
| No invented day, place or speaker of the week                     | Passed: only the confirmed day and place                                     |
| One `how-to-join` on the page                                     | Passed. The new part is `membership-journey`                                 |
| Logos: no jump, no gap, same visual size, undistorted             | Passed, up to 2560 pixels                                                    |
| Logos wait for the pointer and the keyboard; a finger pushes them | Passed. The finger was tested in Chromium only                               |
| Less movement, or no scripts                                      | Passed: all 17 logos in rows, nothing moves                                  |
| Copies hidden from people who listen to the page                  | Passed                                                                       |
| Nothing from other websites                                       | Passed                                                                       |
| Letters of double size on a small phone                           | Passed after a correction: the steps and one button left the screen at first |

### Checks beside the baseline

| Check                                   | W00            | W05            | W07            |
| --------------------------------------- | -------------- | -------------- | -------------- |
| Unit tests                              | 989            | 1,024          | 1,035          |
| Database tests                          | 987            | 994            | 994            |
| Browser tests                           | 226, 1 skipped | 319, 1 skipped | 346, 1 skipped |
| Formatting, lint, types, build, secrets | Clean          | Clean          | Clean          |

The first full browser run had five failures. Four were one check at four sizes, "nothing is clipped" in `design.spec.ts`: it met logos that wait beside the screen for their turn. It now leaves out what is inside the moving strip, and only that; a test of W07 checks that all logos fit when the strip stands still. The fifth, "the server refuses to start with unsafe settings", ran out of its 20 seconds. Alone it passed three times in about a second. Other work ran on the computer at that moment, which may be the reason but is not proven. The whole run was repeated and passed, and ran once more after the review.

The numbers above are from the runs after the review. In Safari's engine 105 website tests passed, 5 were skipped, and the known keyboard test of the menu failed, as in W02.

**Rules broken on purpose:** 7, among them drafts in production, a required Global ID, an invented date and a stretched logo. Tests noticed all of them.

### Comparison with the portal

Command 1 of the policy lists the same 17 files as after W05. Only `src/app/routes.ts` changed again, by two lines, as approved. Command 2: `entry.spec.ts` is as before, and `design.spec.ts` has the exception above. Tests of the website follow the new headings and pages.

### To know

- **Files in `public/images` can be opened by their address, also while an article is a draft.** Take out what is not approved before a release.
- The picture of the week is generated, and also stands on slide 5.

### Not checked

A real phone, a screen reader used by a person, Firefox, and Safari itself.

## W08, 28 December 2026

**Done:** the inner pages, all with the same top of 200 pixels: about, leadership, membership directory, news and articles, gallery with two albums, shop with three items and a cart, questions, contact and International Coaching Week. The pages for events and search got the same top. The [content register](content-migration-register.md#5-where-each-page-comes-from) names the source of each page, and [decision 47](decisions/0047-website-pages-and-enquiries.md) explains the form, the cart and the way back after signing in.

### Answers of the product lead, 28 December 2026

- The 14 leaders are current and agreed to portrait and profile. No terms of office are shown.
- Event photographs may be used, and the people on them agree.
- The shop goes up to the cart. At the payment it says "Not available to buy here yet" with a link to Contact, until Paystack is connected. The prices are right.
- The address in Ikoyi is right. No telephone number for now, a Google map with the address, and the email address.

### Changes after the first review, 28 December 2026

- A Google map stands inside the Contact page. `src/proxy.ts` allows its one address, on that page only.
- The book is called "An African Experience", as on its cover.
- The draft of the privacy policy names the Contact form and the map, on the page and in its Word copy.
- The Board of Trustees stands above the executive leadership.
- The product lead approved the words of the pages, and that four leaders have no profile and the school photographs stay out.

### Acceptance

| Asked for                                                             | Result                                                                                                                                    |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Every page opens without signing in                                   | Passed. A test opens every link of all pages                                                                                              |
| A top of 200 pixels, white title, dark-blue shade                     | Passed at six widths from 320 to 1920. At 320 pixels a title of more than 30 letters may need one line more                               |
| Members only see the directory                                        | Passed: the public page names nobody, also for a member who is signed in and listed                                                       |
| Back to the directory after signing in                                | Passed, also with a second step. Five other addresses were ignored                                                                        |
| News: categories, words, pages, related articles                      | Passed                                                                                                                                    |
| Gallery: years, large photograph, next and previous, finger, keyboard | Passed. The finger was tested in Chromium only                                                                                            |
| Shop: truthful about buying                                           | Passed: no form, no request and no link to another website from the cart                                                                  |
| Questions: 12 groups, search, open and close                          | Passed. No amount, date or condition is given                                                                                             |
| Contact: checks, spam, clear answers                                  | Passed: one email to the mailbox, none to the visitor or to support, closed without a mailbox                                             |
| A Google map with the address                                         | Passed: the map stands on the Contact page, with a button to open it in Google Maps. No other page may show anything from another website |

### Checks beside the baseline

| Check                                               | W00            | W07            | W08                                                                |
| --------------------------------------------------- | -------------- | -------------- | ------------------------------------------------------------------ |
| Unit tests                                          | 989            | 1,035          | 1,057                                                              |
| Database tests                                      | 987            | 994            | 1,003                                                              |
| Browser tests                                       | 226, 1 skipped | 346, 1 skipped | 405 passed, 1 failed, 2 skipped; the one passed after a correction |
| Formatting, lint, types, build, secrets, migrations | Clean          | Clean          | Clean                                                              |

The numbers are from the last full run, after the review. The one failure: a member filled in the sign-in form before its scripts had come, and the form only opened the page again. That is how the form of the portal has always worked, so the test now waits. After that run one part of the questions page changed. All tests of the pages then passed, but the full run was not repeated.

**An earlier full run had five failures.** They were corrected in the tests:

The start-up check did not empty the new setting `CONTACT_EMAIL`. Two checks of search expected the old first answer to "receipt", or took the way back at the top of the page for a result. One expected the old titles of two pages. One, of the phone menu, met a long page for the first time: the test tool scrolled it by itself. With the position of a real finger the page stays still, and the check is as strict as before. Also changed: the unit test of search follows the new pages, and the test of the list of articles goes through both of its pages. No check was removed.

**Faults found and corrected:** words typed into the search of the questions before the scripts had come were ignored. A large photograph ran out of the screen on a computer. In Safari’s engine the keyboard lost its place after a photograph was closed.

In Safari’s engine 126 website tests passed, 7 were skipped, and the known keyboard test of the menu failed, as in W02. Tests get an invented answer in place of Google’s map; the real map was looked at once at two widths.

**Rules broken on purpose:** 5, among them any address as a way back, and a cart without a limit. Tests noticed all of them.

### Comparison with the portal

Command 1 of the policy lists 38 files. The ones that are new since W07 are in the table at the top, all approved with the plan. Command 2: beside the tests of the website only the start-up check, the list of pages and the settings test changed, each by added lines.

### To know

- **Google learns about every visitor of the Contact page**, and may set cookies. The draft of the privacy policy says so. The privacy lead decides whether visitors must agree first (D21).
- The product lead approved the words of the pages. An approval by ICF Nigeria itself has not been reported.
- Three photographs of school classes were left out.

### Not checked

A real phone, a screen reader used by a person, Firefox, Safari itself, and an email through a real service.

## W09, 28 December 2026

**Done:** one dark grey footer for the website, the small one in the same colour where somebody signs in, joins or orders, the sign-in for administrators, and the first page behind it. [Decision 48](decisions/0048-global-footer-and-administrators.md) has the reasons. Pictures: the footer on a [computer](website/w09/footer-desktop.webp), [tablet](website/w09/footer-tablet.webp) and [phone](website/w09/footer-phone.webp); the [sign-in](website/w09/admin-desktop.webp) and the [dashboard](website/w09/dashboard-desktop.webp) for administrators.

No new package, setting, table or migration.

### Acceptance

| Asked for                                                      | Result                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Columns, words and copyright line of the brief                 | Passed, letter by letter. No telephone number, because none is confirmed                                                                                                                                                                                     |
| Every destination                                              | Passed: a test presses each link and waits for its page, or its place on the homepage                                                                                                                                                                        |
| One footer on every page                                       | Passed on 30 addresses for visitors and 3 of the portal, all in dark grey                                                                                                                                                                                    |
| Small footer on the pages the brief names                      | Passed: `/sign-in`, `/join`, `/forgot-password`, `/activate` and `/shop/cart`. Also on the pages that finish the same tasks: `/activate/confirm`, `/reset-password`, `/verify-email`, `/email-change`, `/events/place`, and on both pages for administrators |
| Every screen                                                   | Passed at seven widths from 1920 to 320 pixels: five, three or two columns, nothing cut off                                                                                                                                                                  |
| Keyboard                                                       | Passed in Chromium. In Safari's engine Tab skips links, as before                                                                                                                                                                                            |
| "ICF Admin" before "Support", on `/sign-in` only, in a new tab | Passed                                                                                                                                                                                                                                                       |
| `/admin`: no quick links, an eye for the password              | Passed                                                                                                                                                                                                                                                       |
| Only administrators get in                                     | Passed: visitors, members, President and Membership Director were refused. The list of all roles is in `portal.spec.ts`                                                                                                                                      |
| "Sign Out" right after the main menu                           | Passed at six widths. On a phone it stands inside the menu                                                                                                                                                                                                   |
| Account set up by its owner                                    | Passed with an invented person: short and unequal passwords were refused, and the password never appeared. It refuses on staging and production                                                                                                              |

### Checks beside the baseline

| Check                                               | W00            | W08                             | W09                                                                         |
| --------------------------------------------------- | -------------- | ------------------------------- | --------------------------------------------------------------------------- |
| Unit tests                                          | 989            | 1,057                           | 1,061                                                                       |
| Database tests                                      | 987            | 1,003                           | 1,006                                                                       |
| Browser tests                                       | 226, 1 skipped | 405 passed, 1 failed, 2 skipped | 419 passed, 2 failed, 2 skipped; both passed after a correction of the test |
| Formatting, lint, types, build, secrets, migrations | Clean          | Clean                           | Clean                                                                       |

**The two failures:** a new test shared its network address with others and met the limit on sign-ins. A test of search looked for "Gallery" on the whole page, and the footer now has a link of that name too. After the corrections all 18 tests of both files passed. The full run was not repeated, and the program did not change after it.

One unit test, of the borders between modules, ran out of time while the database tests ran beside it. It passed alone and in the next full run.

In Safari's engine 136 tests of the website and the administrators' pages passed, 8 were skipped, and the known keyboard test of the menu failed, as in W02.

**Rules broken on purpose:** 6, among them a dashboard without its check, and the command on a server. Tests noticed all of them.

### Comparison with the portal

Command 1 of the policy lists 56 files. The ones that are new since W08 are in the table at the top. Command 2, changes to tests from before W09:

- `entry.spec.ts` and `support.spec.ts`: the small footer is checked on `/sign-in`, because the homepage and the page for missing addresses have the global one.
- `website-header.spec.ts` and `website-search.spec.ts`: links of the menu are looked for in the header, because the footer has the same names.
- `routes.test.ts`: finds each protected page by its address instead of one folder. `website-pages.test.ts` and `website.test.ts` follow the cart to its new folder.
- `portal.spec.ts` and `pages.spec.ts`: one more page each.

No check was removed.

### To know

- The small footer still says "© 2026 ICF Nigeria", with the year of the day. The global one says 2027, as the brief asks.
- The dashboard leads only to what works today. Editing pages, members, enquiries and orders there needs its own plan and approval.

### Not checked

A real phone, a screen reader used by a person, Firefox and Safari itself.

## A1, dashboard: tabs, overview and change history, 28 December 2026

**Done:** tabs on the left, an overview with numbers that are read when the page opens, and a history of changes. Pictures: [overview](website/a1/overview-desktop.webp) and [history](website/a1/history-desktop.webp), with invented people. No new package, setting, table or migration.

| Asked for in the plan                                       | Result                                                                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Tabs on the left, one button on a small screen              | Passed at six widths from 1920 to 320 pixels, by mouse and keyboard. No tab leads to something that is not built |
| Decisions waiting, failed jobs, enquiries, sign-in problems | Passed: each number was compared with known records. A number that cannot be read says so and does not show zero |
| No name or word of an enquiry                               | Passed                                                                                                           |
| History of the person's own changes and of the website      | Passed: payments, applications and roles decided by somebody else never appear, also when nobody was signed in   |
| Only the super admin                                        | Passed: all twelve other roles were refused each number and the history, and visitors both pages                 |
| Opening the full history is recorded                        | Passed                                                                                                           |

**Checks:** 1,062 unit and 1,012 database tests passed. The full browser run passed 423, with 2 skipped and none failed. In Safari’s engine the tests of the dashboard, footer and header ran: 22 passed, 1 was skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the checks for secrets and migrations were clean. Six rules were broken on purpose, and tests noticed all of them.

**Tests changed:** the list of pages for each role and the list of permissions each have one line more. `admin.spec.ts` has two new tests. No check was removed.

**To know:** no change to the website is recorded yet, because nothing can be edited there. The history shows such changes by itself once their names begin with `website.`.

**Not checked:** a real phone, a screen reader used by a person, Firefox and Safari itself.

## A2, dashboard: the page editor, 28 December 2026

**Done:** the tab "Pages", an editor with the words of today in it, drafts, a preview, publishing and earlier versions. [Decision 50](decisions/0050-editing-the-pages.md) has the reasons. Pictures: [list](website/a2/pages-desktop.webp), [editor](website/a2/editor-desktop.webp), [editor on a phone](website/a2/editor-phone.webp) and [preview](website/a2/preview-desktop.webp).

| Asked for in the plan                            | Result                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Pages look the same until something is published | Passed: the HTML of 10 pages was compared before and after, and is the same                                                   |
| Editor under the security rules of the website   | Passed in Chromium and Safari's engine. No rule was loosened                                                                  |
| Draft, preview, publish, restore                 | Passed: a visitor in another browser saw nothing of the draft, then the new words, then exactly the old page. Search followed |
| Two windows at once                              | Passed, also at the same moment: one wins, the other keeps its words on the screen                                            |
| Text from Word                                   | Passed with invented text: headings, lists, bold and secure links stay. Programs, frames, pictures and styles go              |
| Harmful code and links                           | Passed: 18 kinds of address and 12 kinds of content were refused by the server                                                |
| Only the super admin                             | Passed: the other twelve roles, and the super admin without the second step, were refused each action                         |
| Keyboard, phone                                  | Passed: the buttons by keyboard alone, and no page sticks out at five widths from 1440 to 320 pixels                          |
| Published versions never change                  | Passed: the database refused it                                                                                               |

**News & Articles and Gallery** have no introduction today, so they are not in the list. The buttons, and the note about payment in the shop, stay fixed.

**Checks:** 1,099 unit tests and 1,019 database tests passed. The full browser run passed 430, with 2 skipped and none failed. In Safari's engine the tests of the editor, dashboard, homepage and inner pages ran: 55 passed, 3 were skipped. Formatting, lint, types, build and the checks for secrets, migrations and known weaknesses of packages were clean. The operations rehearsal failed the first time, because the portal did not start within 20 seconds while the development site was using the memory of the computer. With that site stopped, it passed in full. Eight rules were broken on purpose, and tests noticed all of them.

**What the tests found on the way:** text with a heading or a link could not be saved, and the portal may not delete a finished draft. Both are corrected. The second without a new right: the draft is emptied. In the full unit run the test of the borders between modules ran out of time, as before. It passed alone.

**Comparison with the portal:** command 1 lists 79 files. Since A1 lines were only added to files of the portal. Tests changed: the lists of pages, permissions and tabs, and the number of protected tables, each have the new entries. `website-search.test.ts` now allows a second question to the database, and gives its exact words. `admin-dashboard.test.ts` allows the real changes of the website beside its own. `website.test.ts` names the one file that reads the published words. No check was removed.

**To know:** search now also finds the words on the pages about the directory, contact, shop and questions, so a few more results can appear. The published words are only in the database of this computer.

**Not checked:** Word itself, a real phone, a screen reader used by a person, Firefox and Safari itself.

## A3.1, dashboard: lists and pictures, 28 December 2026

**Done:** the tab "Content" for questions, leaders, partners, homepage slides and the shop, and the tab "Pictures". Draft, preview, publishing and earlier versions work as in A2. [Decision 51](decisions/0051-lists-and-pictures.md) has the reasons. Pictures: [content](website/a3/content-desktop.webp), [leaders](website/a3/leaders-desktop.webp), [pictures](website/a3/pictures-desktop.webp) and [preview of a slide](website/a3/slide-desktop.webp).

| Asked for in the plan                                   | Result                                                                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public pages look the same until something is published | Passed: the HTML of 13 pages and the answers to 12 searches were compared. The only difference is a closing slash in two links on the questions page         |
| Add, edit, move, remove, publish and restore            | Passed in the browser and the database. The shop, its product page, the cart and the search followed                                                         |
| Visitors, members and other staff                       | Passed: the other twelve roles, and the super admin without the second step, could not read, edit, publish, upload or erase, nor open an unpublished picture |
| Wrong, damaged and too large files                      | Passed: refused, and kept nowhere                                                                                                                            |
| Every picture has a description and an agreement        | Passed: refused without them                                                                                                                                 |
| Erasing                                                 | Passed: refused while a published page shows it, also at the same moment as publishing. Otherwise the file is gone                                           |
| Two windows at once                                     | Passed: the older one cannot save                                                                                                                            |
| Phone and computer                                      | Passed: no page sticks out from 1920 to 320 pixels                                                                                                           |

**Checks:** 1,135 unit tests and 1,028 database tests passed. The full browser run passed 434, with 2 skipped and none failed. Formatting, lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Ten rules were broken on purpose, and tests noticed all of them.

**Safari's engine:** 108 passed, 6 were skipped and 1 failed. The inner pages at 320 pixels stopped for a minute at an album of the gallery, while other tests ran beside it. Alone it passed three times out of three, in 5 to 7 seconds. The cause is not known.

**What the tests and the review found on the way:** a refused picture of a new entry was named by an address that it did not have yet. A picture could stay "Being checked" for ever if its check was over before its description was saved. Both are corrected and have a test.

**Comparison with the portal:** since A2, files of the portal changed only as in the table above. Tests changed: the lists of pages, tabs and kinds of files have the new entries. Three tests of the website take their content from the lists. `website.test.ts` names what the website may take from the portal for the added pictures. No check was removed.

**To know:** published lists are only in the database of this computer. A picture on a real server waits for storage and a scanner (D19). At most 30 files an hour can be added.

**Not checked:** a real phone, a screen reader used by a person, Firefox and Safari itself, and a photograph straight from a phone's camera.

## A3.2, dashboard: news, articles and albums, 29 December 2026

**Done:** the tab "Content" now has News & Articles and the Gallery. Each article and album has its own draft, preview, publishing, earlier versions and address. An article or album can be taken off the website and brought back. [Decision 52](decisions/0052-articles-and-albums.md) has the reasons. Pictures: [articles](website/a32/articles.webp), [preview](website/a32/preview.webp), [albums](website/a32/albums.webp) and [an album on a phone](website/a32/album-phone.webp).

| Asked for in the plan                                         | Result                                                                                                                       |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Public pages look the same until something is published       | Passed: 23 pages and the answers of the search were compared, with no difference                                             |
| Write an article with date, author, category and photograph   | Passed in the browser: draft, preview, publishing, list of news and search. The homepage was not opened with a new article   |
| Make an album, choose, describe and order photographs         | Passed in the browser, with two photographs chosen at once and their order changed                                           |
| The address cannot change after publishing                    | Passed, also with three articles of the same title at the same moment                                                        |
| Without an approval the live website does not show an article | Passed. The editor and the list say so                                                                                       |
| Taking off, and bringing back                                 | Passed: the page, its added photograph and the search result are gone at once, and return with the next publication          |
| Visitors, members and other staff                             | Passed: the other twelve roles, and the super admin without the second step, could not list, read, edit, publish or take off |
| Two windows at once, restoring                                | Passed: the older window cannot save, publish or take off                                                                    |
| Phone and computer                                            | Passed: nothing sticks out from 1440 to 320 pixels                                                                           |

**Checks:** 1,161 unit tests and 1,037 database tests passed. The full browser run passed 437, with 2 skipped and none failed. Formatting, lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Ten rules were broken on purpose. Tests noticed nine. The tenth, who may list articles, is checked twice, and the second check still refused everybody.

**Safari's engine:** 142 passed, 8 were skipped and 3 failed. One is the keyboard test of the menu, known since W02. In the other two, the test of a new article and one of the homepage, the engine stopped answering while other tests ran beside it. Alone both passed four times out of four. The editor was measured there and is not slow. The cause of the stops is not known; A3.1 had one like them.

**What the tests and the review found on the way:** taking an article off dropped words that were typed and not saved; they are now kept as the draft. Search read the articles twice after a publication, and could keep an incomplete answer. The preview of an older article showed a page of the list on which it does not stand. The editor said that visitors read an article that the live website hides. All are corrected.

**Tests that changed:** those of news, gallery and search take the content from the new place. The test of what search asks the database names each permitted question again, because there are more of them now. The test of the change history no longer expects at most two pages, and checks the last one too. No check was removed.

**To know:** the points under "Consequences" of decision 52, above all that published articles are only in the database of this computer.

**Not checked:** a real phone, a screen reader used by a person, Firefox and Safari itself.

## A4.1, dashboard: members, 29 December 2026

**Done:** the tab "Members" lists every member for the super admin, opens one record with less than Membership sees, and asks the President to suspend or close a membership. It is closed on staging and production. [Decision 53](decisions/0053-the-super-admin-and-members.md) has the reasons. Pictures, with invented people: [list](website/a41/list.webp), [record](website/a41/record.webp), [a request that waits](website/a41/waiting.webp) and [a record on a phone](website/a41/record-phone.webp).

| Asked for in the plan                                                       | Result                                                                                                                                        |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Search, status filters and pages; closed records hidden unless chosen       | Passed. A search also says how many closed records match                                                                                      |
| Less than Membership sees                                                   | Passed: phone, city, biography, birthday, a document and its name, an unverified ID and a note were put on a record, and none left the server |
| Every record opened is recorded                                             | Passed. Showing the list, or pointing at a line, records nothing                                                                              |
| Ask for a suspension or closing; the President confirms                     | Passed in the browser, up to the member who can no longer open their events                                                                   |
| Everybody else                                                              | Passed: the other twelve roles, and the super admin without the second step, could not list, read or ask                                      |
| Own record, second request, two at once, short reason, lifting a suspension | Passed: each is refused                                                                                                                       |
| Closed on a server                                                          | Passed: staging and production do not start with it open, and the page then shows nobody                                                      |
| Phone and computer                                                          | Passed: nothing sticks out from 1440 to 320 pixels                                                                                            |

**Checks:** 1,164 unit tests and 1,051 database tests passed. The full browser run passed 440, with 2 skipped and 1 failed: a test that starts a staging server with every setting closed did not name the new setting. It was added there, and that file then passed 10 of 10. The full run was not repeated. Formatting, lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Twelve rules were broken on purpose, and tests noticed all twelve.

**Safari's engine:** the 12 tests of the dashboard's frame and of members passed. One needed over a minute there and about ten seconds in Chrome. The other tests of the website were not repeated in it.

**What the tests found on the way:** the change history hid requests that the super admin made, because it took every "opened" for looking. It now leaves out only opened files and receipts.

**Tests that changed:** the lists of roles, settings, tabs and pages name the new ones. The test of the change history also expects a request in it. No check was removed.

**Comparison with the portal before the website:** the files of the portal that changed for A4.1 are in the table above. No page of the portal changed.

**To know:** the President's page said that only the Membership Director asks. The product lead approved the correction, and it was made with A4.2.

**Not checked:** a real phone, a screen reader used by a person, Firefox, Safari itself and the staging rehearsal.

## A4.2, dashboard: applications, 29 December 2026

**Done:** the tab "Applications" lists every application that was sent, opens one with less than Membership sees, and lets the super admin approve it while the Membership Director is away. It is closed on staging and production. [Decision 54](decisions/0054-approving-for-an-absent-director.md) has the reasons. Pictures, with invented people: [list](website/a42/list.webp), [an application to approve](website/a42/record.webp), [confirming on a phone](website/a42/confirm-phone.webp) and [after the approval](website/a42/approved.webp).

| Asked for in the plan                                           | Result                                                                                                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sent applications only, never drafts                            | Passed. Changes that the applicant has not sent do not show either                                                                                         |
| What is needed to decide; documents do not open                 | Passed: phone, birthday, the name of a document and its number never left the server                                                                       |
| Every application opened is recorded                            | Passed. Showing the list, or pointing at a line, records nothing                                                                                           |
| Approving with the reason for the absence; the Director is told | Passed in the browser: the Director reads the message and both reasons. The applicant sees neither                                                         |
| Password and code from the last ten minutes                     | Passed. The page asks for them itself. If the time runs out while writing, the words stay                                                                  |
| The rules of the Director                                       | Passed: unchecked document, unchecked duplicate, own application, unanswered question and old page are refused. Nobody becomes a member or gets an invoice |
| Approve only                                                    | Passed: the super admin cannot decline, ask or record a finding                                                                                            |
| Everybody else                                                  | Passed: the other twelve roles, and the super admin without the second step, could not list, read or approve                                               |
| Two people at once                                              | Passed: one decision, and the Director is told only if somebody stood in                                                                                   |
| Closed on a server                                              | Passed: the page shows nobody                                                                                                                              |
| Phone and computer                                              | Passed: nothing sticks out from 1440 to 320 pixels                                                                                                         |

**Checks:** 1,167 unit tests and 1,064 database tests passed. The full browser run passed 444, with 1 skipped and 1 failed: while the test of all website links followed them, another test took its own album off the website. Alone, its file passed, with 1 skipped. The full run was not repeated. Formatting, lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Sixteen rules were broken on purpose, and tests noticed all sixteen.

**Safari's engine:** 14 of the 15 tests of the dashboard's frame, members and applications passed. One ran out of its two minutes while others ran. Alone it passed in 41 seconds.

**Tests that changed:** the lists of permissions, tabs and pages name the new ones. No check was removed.

**Comparison with the portal before the website:** the files of the portal that changed for A4.2 are in the table above. One sentence on the President's page is the only change that anybody in the portal sees.

**To know:** the portal cannot check that the Director is away, and an approval cannot be undone. The points under "Consequences" of decision 54.

**Not checked:** a real phone, a screen reader used by a person, Firefox, Safari itself and the staging rehearsal.

## A5.1, dashboard: enquiries, 29 December 2026

**Done:** the tab "Enquiries" lists what visitors wrote on the Contact page. The super admin reads one, replies from their own email program, and marks it as answered or as spam, which erases the words. It is closed on staging and production. [Decision 55](decisions/0055-enquiries-in-the-dashboard.md) has the reasons. Pictures, with an invented person: [list](website/a51/list.webp), [an enquiry](website/a51/enquiry.webp), [on a phone](website/a51/enquiry-phone.webp) and [after marking it](website/a51/answered.webp).

| Asked for in the plan                                 | Result                                                                                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Search, and filters for subject, waiting and answered | Passed: found by name, address, subject and reference. The list never holds the message or the telephone number              |
| Every enquiry opened is recorded                      | Passed. Showing the list, or pointing at a line, records nothing                                                             |
| Reply                                                 | The button holds the address and the subject for the person's own email program. No program was opened in the test           |
| Marking erases name, email, telephone and words       | Passed: nothing of them is left in the enquiry, the audit history or the record of the email                                 |
| Spam erased the same way and counted apart            | Passed                                                                                                                       |
| The email still goes to the mailbox                   | Passed: once, with the words. The page says whether it has gone                                                              |
| Warning after 14 days, nothing erased by itself       | Passed: 15 days warns, 13 does not                                                                                           |
| Two people, or two windows, at once                   | Passed: the first counts, the second is told                                                                                 |
| Everybody else                                        | Passed: the other twelve roles, and the super admin without the second step, could not list, read, count or mark             |
| Closed on a server                                    | Passed: the page shows nobody, staging and production refuse the setting, and enquiries are erased after the email as before |
| Phone and computer                                    | Passed: nothing sticks out from 1440 to 320 pixels, also with very long words                                                |

**Checks:** 1,076 database tests passed, and the full browser run passed 448, with 2 skipped. Of 1,170 unit tests 1,169 passed. The one that failed says that no program may publish the project, and it found a workflow that was added on GitHub. The check of formatting named the same file and no other. The product lead had it removed, and then both passed. Lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Fifteen rules were broken on purpose. Tests noticed thirteen at first; two checks were added, and then all fifteen were noticed.

**Safari's engine:** 17 of the 19 tests of the dashboard's frame, members, applications and enquiries passed, among them all four of enquiries. Two older ones ran out of time. Alone they passed two times out of two. The cause is not known.

**Tests that changed:** the lists of permissions, settings, tabs and pages name the new ones. The test of the Contact form now says that it is about the closed list. No check was removed.

**Comparison with the portal before the website:** the files of the portal that changed for A5.1 are in the table above. Nobody else in the portal sees a difference.

**To know:** an enquiry that nobody marks stays until somebody does. The privacy lead settles a limit before this opens on a server (D21). The Word copy of the privacy draft does not have the changed sentence yet.

**Not checked:** a real phone, a screen reader used by a person, Firefox, Safari itself and the staging rehearsal.

## A5.2, dashboard: page views, 29 December 2026

**Done:** the tab "Page views" shows how often the public pages were opened in the last 7, 30 or 90 days: per day, per page, by phone or computer, and by where visits came from. It counts without cookies and keeps nothing about a visitor. It is closed on staging and production. [Decision 56](decisions/0056-counting-page-views.md) has the reasons. Pictures, with invented numbers: [all pages](website/a52/all.webp), [one page](website/a52/page.webp) and [on a phone](website/a52/page-phone.webp).

| Asked for in the plan                                    | Result                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Views per page and per day, most read pages              | Passed. The chart and its table say the same. Days before counting began say "Not counted yet"                                                                                                                                                                       |
| Phone or computer                                        | Passed. A tablet counts as a computer                                                                                                                                                                                                                                |
| Search engine, social media, another website or directly | Passed for 19 kinds of addresses, also names that only look like a search engine. The browser sends the kind, never the address                                                                                                                                      |
| No cookies, network addresses or names                   | Passed: the browser stored nothing, and the table has no column for any of it. Chromium sent no cookie, also for a signed-in person. Safari's engine adds the sign-in cookie against the wish of the page, so the server never reads it, which has a test of its own |
| Public pages only                                        | Passed: every address of the portal is either on the list of counted pages or named as not counted. The dashboard, the workspace, activation, forgotten password, the cart and the search sent nothing                                                               |
| No false counts                                          | Passed: invented pages, private pages, extra details, robots, other websites and more than 120 views a minute from one network were not counted. Twenty at once were counted as twenty                                                                               |
| Everybody else                                           | Passed: the other twelve roles, and the super admin without the second step, could not read the totals                                                                                                                                                               |
| Closed on a server                                       | Passed: pages send nothing, the tab shows nothing, and staging and production refuse the setting                                                                                                                                                                     |
| Phone and computer                                       | Passed: nothing sticks out from 1440 to 320 pixels, for each period                                                                                                                                                                                                  |

**Checks:** 1,195 unit tests and 1,087 database tests passed. The full browser run passed 451, with 2 skipped and 1 failed: the test of the shop, which did not expect the count of the Contact page. Corrected, its file passed with those of page views and safety; the full run was not repeated. An earlier full run found that the new address answered other websites with 204 instead of refusing them, which was corrected. The operations rehearsal lost a connection once and passed when repeated. The cause is not known. Formatting, lint, types, build and the checks for secrets, migrations and known weaknesses of packages were clean. Seventeen rules were broken on purpose, and tests noticed all seventeen.

**Safari's engine:** 15 of the 16 tests of the dashboard's frame, enquiries and page views passed. The last one found the cookie described in decision 56. After the correction all four tests of page views passed.

**Tests that changed:** the lists of permissions, settings, tabs and pages name the new ones. The test of the shop found that something is sent while a cart is filled. It now lets exactly the count of a page pass, with its three details and nothing else.

**Comparison with the portal before the website:** the files of the portal that changed for A5.2 are in the table above. Nobody in the portal sees a difference.

**To know:** the points under "Consequences" of decision 56. The Word copy of the privacy draft does not have the changed sentences of A5.1 and A5.2 yet.

**Not checked:** a real phone, a screen reader used by a person, Firefox, Safari itself, visits that really came from a search engine or a social network, and the staging rehearsal.

## At the end of each step

Write here: files changed, the output of both comparisons in the policy, results of the checks beside the baseline, what was not checked, and any change to a test with its reason.
