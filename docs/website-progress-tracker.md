# Public website: progress

Only for W00 to W10. The portal keeps its own [log](implementation-log.md) and [requirements](requirements.md). The [plan](website-development-plan.md) describes the steps. Every step follows the [preservation policy](portal-preservation-policy.md).

| Step | Subject                                              | State                                                | Portal check                                 |
| ---- | ---------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| W00  | Preservation audit, checkpoint, baseline             | Done 27 December 2026: [audit](website/w00-audit.md) | Only papers added                            |
| W01  | Existing system audit and integration plan           | Done and approved 27 December 2026                   | Only papers changed                          |
| W02  | Global header and navigation                         | Done and approved 27 December 2026                   | Changes listed below. No portal check failed |
| W03  | Website search                                       | Not started                                          |                                              |
| W04  | Homepage hero and slider                             | Not started                                          |                                              |
| W05  | Introduction and impact                              | Not started                                          |                                              |
| W06  | Existing portal integration                          | Not started                                          |                                              |
| W07  | News, ICW, membership steps and partners             | Not started                                          |                                              |
| W08  | Public inner pages                                   | Not started                                          |                                              |
| W09  | Global footer                                        | Not started                                          |                                              |
| W10  | Testing, SEO, accessibility and deployment readiness | Not started                                          |                                              |

## Approved changes to files of the portal

Each one gets a line here: the file, what changed, why, who approved it and when.

| File                                                                                                                                                    | What may change                                                    | Why                                                                                                    | Approved                                                                                                              | Used in         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------- |
| `src/app/routes.ts`                                                                                                                                     | New lines for public pages in the list of open pages. Nothing else | A test needs every page in the list (F1)                                                               | Product lead, 27 December 2026                                                                                        | W02: nine lines |
| Browser tests of the homepage                                                                                                                           | Only checks of the homepage, each explained, never weaker          | The homepage will change (F3)                                                                          | Product lead, 27 December 2026                                                                                        | W02: two checks |
| Page files of `/join`, `/events` (2), `/support` and `legal-page.tsx`                                                                                   | Only the frame around the page: `PageShell` becomes `WebsiteFrame` | Website header on these pages (answer 1 of W01)                                                        | Product lead, 27 December 2026                                                                                        | W02             |
| Page files of `/sign-in`, `/activate` (2), `/forgot-password`, `/reset-password`, `/verify-email`, `/email-change`, `/events/place` and `not-found.tsx` | The same, only the frame                                           | "Portal" beside the logo on `/sign-in` only (brief of W02). The old frame shows the word on every page | Product lead, 27 December 2026, at the review of W02. The plan of W01 had said that these pages keep the portal frame | W02             |
| `scripts/secret-shapes.ts`                                                                                                                              | The check for secrets lets exactly `info@icfnigeria.org` pass      | The brief publishes this address in the header                                                         | Product lead, 27 December 2026, at the review of W02                                                                  | W02             |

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

## At the end of each step

Write here: files changed, the output of both comparisons in the policy, results of the checks beside the baseline, what was not checked, and any change to a test with its reason.
