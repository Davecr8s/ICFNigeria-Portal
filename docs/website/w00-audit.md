# W00: audit of the portal before the public website

27 December 2026, on the developer's computer. Only papers were added. No code, setting or database changed. The rules are in the [preservation policy](../portal-preservation-policy.md).

## 1. Checkpoint

| What        | Result                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------- |
| Repository  | Clean before the start: nothing uncommitted, nothing set aside. 48 commits. No copy elsewhere |
| Checkpoint  | Local tag `portal-baseline-w00` on `044eeda` (P30-B), the last commit of `main`               |
| Branch      | `public-website`, local. `main` stays the portal                                              |
| Way back    | `git switch main`. The tag rebuilds the portal as it was                                      |
| Not covered | The checkpoint is on the same computer. It is not a backup                                    |

## 2. Portal steps

P00 to P40, P30-A, P30-B and S1 are built and committed: see the [change log](../../CHANGELOG.md). None is accepted by ICF Nigeria. Releases 1A and 1B are both No-go. Next for the portal, and untouched by this work: staging, the open decisions and the two legal drafts.

## 3. Routes

`src/app/routes.ts` is the full list: 73 protected pages, 25 open pages and 22 public addresses for programs, which make their own checks. A test fails if a page is missing from it.

| Group     | Routes                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Open      | `/`, `/join`, `/events` and below, `/sign-in`, `/support`, `/terms-and-conditions`, `/privacy`, `/activate`, password and email pages |
| Applicant | `/application` and below                                                                                                              |
| Member    | `/member` and below, `/payment` and below                                                                                             |
| Staff     | `/staff` with Membership, Finance, Education, Governance, approvals, access, handover, support, audit and jobs                        |
| Board     | `/board` and below, `/measures`                                                                                                       |

`/#how-to-join` exists on the homepage. The menu of every portal page links to it.

## 4. Baseline of tests

Commit `044eeda`, before any change:

| Check                              | Result                                |
| ---------------------------------- | ------------------------------------- |
| Formatting, lint, types            | Clean                                 |
| Secrets                            | 0 findings                            |
| Database changes                   | 30 migrations, 0 problems             |
| Build                              | Passed                                |
| Unit                               | 989 passed, 0 failed                  |
| Database                           | 987 passed, 0 failed                  |
| Browser: Chromium, computer, phone | 201 passed, 0 failed                  |
| Browser: WebKit, run alone         | 25 passed, 0 failed, 1 skipped        |
| **All tests**                      | **2,202 passed, 0 failed, 1 skipped** |

The rehearsals were not run again. They passed in the complete run of P30-B, on the same code (fingerprint `0a939feea2ccf416`).

Known before the website: DEF-39-01, DEF-39-03 and DEF-35-15 are open. `module-boundaries.test.ts` failed once on a busy computer and passed when repeated.

## 5. Where the website meets the portal

| No. | Finding                                                                                                                              | Effect                                                             | Separate way, or what is needed                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| F1  | Every new page must be listed in `src/app/routes.ts`, a file of the portal                                                           | None on access, if lines are only added to the open list           | No separate way without weakening the test. **Approval needed: only new lines in the open list**                   |
| F2  | `/events`, `/join`, `/sign-in`, `/support` and the legal pages share one frame with the signed-in pages (`PageShell`)                | A visitor who leaves the website sees the header of the portal     | Leave them as they are. A website header on these pages would change protected pages and needs its own approval    |
| F3  | Browser tests check the homepage of today: its two "Apply for Membership" links, five photographs and "Your membership"              | They will fail once the homepage changes, though nothing is broken | **Approval needed: change only the checks of the homepage, each explained, never weaker**                          |
| F4  | All pages tell search engines to stay away                                                                                           | Search engines will not find the website                           | The website layout can set its own rule later. It stays closed until publication is approved                       |
| F5  | The security policy allows only our own files: no maps, videos, feeds or fonts of other companies, and no styles written into a page | Such things will not load                                          | Use links and own images. The policy does not change                                                               |
| F6  | Only the folders `brand` and `hero` are kept by browsers                                                                             | Images elsewhere load again each time                              | Put website images below `public/hero/website`. No setting changes                                                 |
| F7  | The colours and styles of the portal and the website end in one file                                                                 | A changed value would reach the portal                             | Only use what exists. Extra styles count only inside the website layout                                            |
| F8  | The approved photographs are generated and show no real members ([record 8](../decisions/0008-brand.md))                             | A gallery with them would mislead                                  | The gallery needs real photographs, with the permission of the people in them (D21, D22)                           |
| F9  | The project holds no approved words about ICF Nigeria: history, Board members, partners, news, address                               | Those pages would be empty or invented                             | ICF Nigeria supplies them. Until then a page says so or stays out of the menu                                      |
| F10 | The proposal does not include a new public website, and publishing articles needs its own study                                      | It may be unpaid or disputed work                                  | [Decision 46](../decisions/0046-public-website.md) records the instruction. **The Board should confirm the scope** |
| F11 | The website of today is WordPress with a shop                                                                                        | Replacing it affects its domain, old addresses, content and orders | Decide before publication (D17). It does not stop development                                                      |
| F12 | Website and portal are one application                                                                                               | The website cannot go live while the portal may not be deployed    | A separate approval could publish the application with the features of the portal closed                           |

## 6. Conclusion

The website can be built beside the portal. Two small changes to files of the portal need approval first: F1 and F3. Everything else has a separate way.
