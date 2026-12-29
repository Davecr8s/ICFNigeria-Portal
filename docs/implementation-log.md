# Implementation log

Newest first. Record what was done, what was verified and what was not.

## 29 December 2026: A5.2 page views without cookies

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package and no outside service. Migration 0034 adds the table `page_view` and ran on the development and test databases here. One new permission for the super admin, `page_view_totals:view`, and one setting, `PAGE_VIEWS_MODE`, which staging and production refuse.

**Done:** the super admin sees how often public pages are opened, from daily totals that hold nothing about a visitor. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal and to tests. [Decision 56](decisions/0056-counting-page-views.md) has the reasons.

**Checks:** 1,195 unit tests and 1,087 database tests passed. The full browser run passed 451, with 2 skipped and 1 failed: the test of the shop, which did not expect the count of the Contact page. Corrected, its file passed with those of page views and safety; the full run was not repeated. An earlier full run found that the new address answered other websites with 204 instead of refusing them, which was corrected. The operations rehearsal lost a connection once and passed when repeated. The cause is not known. Formatting, lint, types, build and the checks for secrets, migrations and known weaknesses of packages were clean. Seventeen rules were broken on purpose, and tests noticed all seventeen. In Safari’s engine 15 of the 16 tests of the dashboard's frame, enquiries and page views passed. The last one found the cookie described in decision 56. After the correction all four tests of page views passed.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** the privacy lead on this count, how long totals are kept, and consent (D21). D01 before 1 January 2027 is the most urgent.

**Next step:** A5.3, search settings for each page. Its plan is approved.

## 29 December 2026: A5.1 enquiries in the dashboard

**Built and tested on this computer only, on the branch `public-website`.** This step was not deployed, sent or pushed. No new package. Migration 0033 adds two columns to `contact_enquiry` and ran on the development and test databases here. One new permission for the super admin, `enquiry:handle`, and one setting, `ENQUIRIES_MODE`, which staging and production refuse.

**Done:** the super admin reads what visitors wrote on the Contact page, and marks it as answered or as spam, which erases the words. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal. [Decision 55](decisions/0055-enquiries-in-the-dashboard.md) has the reasons.

**Checks:** 1,076 database tests passed, and the full browser run passed 448, with 2 skipped. Of 1,170 unit tests 1,169 passed. The one that failed says that no program may publish the project, and it found a workflow that was added on GitHub. The check of formatting named the same file and no other. The product lead had it removed, and then both passed. Lint, types, build, the operations rehearsal and the checks for secrets, migrations and known weaknesses of packages were clean. Fifteen rules were broken on purpose. Tests noticed thirteen at first; two checks were added, and then all fifteen were noticed. In Safari’s engine 17 of the 19 tests of the dashboard's frame, members, applications and enquiries passed, among them all four of enquiries. Two older ones ran out of time. Alone they passed two times out of two. The cause is not known.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** DEF-39-01, DEF-39-03 and DEF-35-15, unchanged. New, and not part of this step: `.github/workflows/static.yml` was added on GitHub and published the whole repository to GitHub Pages at each push to this branch. The product lead had it removed here on the same day. On GitHub it stays until the next push, or until it is deleted there. Whether it ever published anything was not checked.

**Decisions needed:** the privacy lead on enquiries that nobody marks (D21). D01 before 1 January 2027 is the most urgent.

**Next step:** A5.2, page views without cookies. Its plan is approved.

## 29 December 2026: A4.2 applications in the dashboard

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, table, migration or setting. One new permission for the super admin, `application:stand_in`, and one new message, to the Membership Director.

**Done:** the super admin sees the applications that were sent, with less than Membership, and approves one while the Membership Director is away (MEM-03, SEC-03). A sentence on the President's page about who asks for a suspension was corrected. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal. [Decision 54](decisions/0054-approving-for-an-absent-director.md) has the reasons.

**Checks:** 1,167 unit and 1,064 database tests passed, and the operations rehearsal. The full browser run passed 444, with 1 skipped and 1 failed, because two tests of the website disturbed each other. Alone, that file passed; the full run was not repeated. In Safari’s engine 14 of 15 tests of the dashboard passed, and the last one passed alone. Formatting, lint, types, build and the checks for secrets, migrations and packages were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** the President and the Secretary on this access (D15). The Board on who approves applications (D10), and on suspension and closing (D28). D01 before 1 January 2027 is the most urgent.

**Next step:** the plan for A5: enquiries, orders, page numbers without cookies and search settings for each page.

## 29 December 2026: A4.1 members in the dashboard

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, table or migration. Two new permissions for the super admin, `member_record:oversee` and `member_record:request_end`, and one setting, `MEMBER_OVERSIGHT_MODE`, which staging and production refuse.

**Done:** the super admin sees every member, with less than Membership, and asks the President to suspend or close a membership (MEM-09, SEC-03). The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal. [Decision 53](decisions/0053-the-super-admin-and-members.md) has the reasons.

**Checks:** 1,164 unit and 1,051 database tests passed, and the operations rehearsal. The full browser run passed 440, with 2 skipped and 1 failed, because a test did not name the new setting. Corrected, its file passed 10 of 10; the full run was not repeated. In Safari’s engine the 12 tests of the dashboard passed. Formatting, lint, types, build and the checks for secrets, migrations and packages were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** the President and the Secretary on this access (D15). The Board on suspension and closing, and whether a closed membership may ever be opened again (D28). D01 before 1 January 2027 is the most urgent.

**Next step:** A4.2, applications. Its plan is approved.

## 29 December 2026: A3.2 news, articles and albums of the website

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting, permission or migration, and no file of the portal changed.

**Done:** the super admin writes articles and makes albums, each with its own draft, preview, versions and lasting address, and takes them off the website or brings them back. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to tests. [Decision 52](decisions/0052-articles-and-albums.md) has the reasons.

**Checks:** 1,161 unit and 1,037 database tests passed, and the operations rehearsal. The full browser run passed 437, with 2 skipped. In Safari’s engine 142 passed, 8 were skipped and 3 failed: the known keyboard test of the menu, and two in which the engine stopped answering while other tests ran. Alone these two passed four times out of four. The cause is not known. Formatting, lint, types, build and the checks for secrets, migrations and packages were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** unchanged. D01 before 1 January 2027 is the most urgent. Who at ICF Nigeria approves articles and may publish in its name.

**Next step:** the plan for A4, members and applications in the dashboard.

## 28 December 2026: A3.1 lists and pictures of the website

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or permission. Migration 0032 adds `website_picture`, lets `stored_file` hold such pictures and the tables of A2 hold articles and albums later. It ran on the development and test databases here.

**Done:** the super admin changes the questions, leaders, partners, homepage slides and shop, and adds, describes and erases pictures. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal and to tests. [Decision 51](decisions/0051-lists-and-pictures.md) has the reasons.

**Checks:** 1,135 unit and 1,028 database tests passed, and the operations rehearsal. The full browser run passed 434, with 2 skipped. In Safari’s engine 108 passed, 6 were skipped and 1 failed: it stopped for a minute at an album of the gallery while other tests ran. Alone it passed three times out of three. The cause is not known. Formatting, lint, types, build and the checks for secrets, migrations and packages were clean.

**Not verified:** a real phone, a photograph straight from its camera, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** unchanged. D01 before 1 January 2027 is still the most urgent.

**Next step:** A3.2, News & Articles and the Gallery. Its plan is approved.

## 28 December 2026: A2 the page editor

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. New packages: four of Tiptap 3.35.3. Migration 0031 adds `website_draft` and `website_version` and ran on the development and test databases here. Two new permissions, `website:edit` and `website:publish`, for the super admin.

**Done:** the super admin changes the words of eight public pages, with drafts, a preview, publishing and earlier versions. The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal and to tests. [Decision 50](decisions/0050-editing-the-pages.md) has the reasons.

**Checks:** 1,099 unit and 1,019 database tests passed. The operations rehearsal failed once, because the portal did not start within 20 seconds while the development site was running beside it; with that site stopped it passed in full. The full browser run passed 430, with 2 skipped. In Safari’s engine 55 tests passed and 3 were skipped. Formatting, lint, types, build and the checks for secrets and migrations were clean.

**Not verified:** Word itself, a real phone, a screen reader used by a person, Firefox and Safari itself. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** who at ICF Nigeria may publish in its name. Whether the words of an enquiry are erased once it is answered or once it is emailed. D01 before 1 January 2027 is still the most urgent.

**Next step:** the plan for A3, lists of content and pictures.

## 28 December 2026: A1 tabs, overview and change history of the dashboard

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change. One new permission, `enquiry_totals:view`, for the super admin.

**Done:** tabs on the left, an overview of what waits and how things run, and a history of what the super admin changed (SEC-03). The [tracker](website-progress-tracker.md) has each point of the plan and the changes to files of the portal.

**Checks:** 1,062 unit and 1,012 database tests passed. The full browser run passed 423, with 2 skipped. In Safari’s engine the tests of the dashboard, footer and header ran: 22 passed, 1 was skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the checks for secrets and migrations were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The operations and staging rehearsals did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** unchanged. D01 before 1 January 2027 is still the most urgent.

**Next step:** the plan for A2, editing the pages of the website, with its tables and the package Tiptap.

## 28 December 2026: W09 global footer and sign-in for administrators

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change.

**Done:** a dark grey footer with five columns on the website, the small footer in the same colour elsewhere, `/admin` with the first page of the "Administrator Control Dashboard", and `npm run admin:setup`, with which the super admin sets up their own account on this computer. The [tracker](website-progress-tracker.md) has each acceptance point, the changes to files of the portal and to tests. [Decision 48](decisions/0048-global-footer-and-administrators.md) has the reasons.

**Checks:** 1,061 unit and 1,006 database tests passed. The full browser run had 419 passed, 2 failed and 2 skipped. Both failures were corrected in the tests, which then passed; the full run was not repeated. In Safari’s engine 136 tests passed, 8 were skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the checks for secrets and migrations were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself. The operations and staging rehearsals did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decided afterwards:** what the dashboard may do to members, how long enquiries are kept, and the editor package: [decision 49](decisions/0049-what-the-dashboard-may-do.md). None of it is built.

**Decisions needed:** the President and the Secretary confirm the part about members before real members are in the portal. D01 before 1 January 2027 is still the most urgent.

**Next step:** the plan for editing the website from the dashboard, or W10.

## 28 December 2026: W08 inner pages of the website

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package. Migration 0030 adds the table `contact_enquiry` and ran on the development and test databases here. New setting: `CONTACT_EMAIL`.

**Done:** all inner pages with their content, a cart without a sale, a contact form with its own mailbox, and the way back to the member directory after signing in. The [tracker](website-progress-tracker.md) has each acceptance point, the changes to files of the portal and the comparison. [Decision 47](decisions/0047-website-pages-and-enquiries.md) has the reasons.

**Checks:** 1,057 unit and 1,003 database tests passed, and the operations rehearsal. The last full browser run had 405 passed, 1 failed and 2 skipped. The failure was corrected in the test. One part of the questions page changed after that run; all tests of the pages then passed, and the full run was not repeated. In Safari’s engine 126 website tests passed, 7 were skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the checks for secrets and migrations were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox, Safari itself and email through a real service. The staging rehearsal did not run.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** whether visitors must agree before the Google map loads (D21); an approval of the words by ICF Nigeria itself; the mailbox for enquiries (D20) and how long it keeps them (D21); a way to stop the logos and slides before publishing (WCAG 2.2.2). D01 before 1 January 2027 is still the most urgent.

**Next step:** W09, the footer.

## 28 December 2026: W07 news, International Coaching Week, membership steps and partners

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change. Two files of the portal changed as approved: `src/app/routes.ts` names two more public pages, and one label of the application form has other words.

**Done:** eight articles with their own pages, a feature and a page for International Coaching Week, four steps to membership in the order of the portal, and 17 partner logos of 2026. W06 needed no work. After a review the section of the portal became grey with its name on the photograph, the partners show as grey logos only, and ICF Nigeria approved the articles, photographs, logos and the day of the conference, as the product lead reported. The [tracker](website-progress-tracker.md) has the sources, each acceptance point and the comparison with the portal.

**Checks:** 1,035 unit, 994 database and 346 browser tests passed, 1 skipped, all after the review. An earlier full run had five failures: one check of clipped content met the moving logos and got an exception for them, and one start-up check ran out of time once. In Safari's engine 105 website tests passed, 5 were skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the check for secrets were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decided afterwards:** the ICF Global ID stays "if applicable", and one label of the application form says so; the article on milestones says 325% growth.

**Decisions needed:** a way to stop the logos and the slides before publishing (WCAG 2.2.2). D01 before 1 January 2027 is still the most urgent.

**Next step:** W08, the inner pages.

## 28 December 2026: W05 introduction and impact on the homepage

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change, and no change to a file of the portal.

**Done:** "About ICF Nigeria" and "Our Impact" below the slides, with the words of the brief and no figures. After a second review the first section got the name "Welcome to ICF Nigeria Chapter" and less space around it, and the headlines of the slides grew by 30% on computers. The [tracker](website-progress-tracker.md) has the pictures, each acceptance point and the comparison with the portal.

**Checks:** 1,024 unit and 994 database tests passed. The full browser run passed 319, with 1 skipped. The database tests ran before the changes the product lead asked for after a first look, which touch only the slides and the two sections. Two tests were corrected: one counted the new photographs as slides, and one of the portal shared its network address with other tests and sometimes met the limit on sign-ins. The tracker explains both. In Safari's engine 79 website tests passed, 4 were skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the check for secrets were clean.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** approval of the words of both sections; words for `/about`, `/membership-directory` and `/faqs`, where their links lead; two new photographs. D01 before 1 January 2027 is still the most urgent.

**Next step:** W06, the section of the portal in the new homepage.

## 28 December 2026: W04 slides of the homepage

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change, and no change to a file of the portal.

**Done:** five slides with the words of the brief at the top of the homepage, 700, 500 and 200 pixels high. After a first look the product lead changed the height, moved the arrows to the sides and removed the pause button. The section of the portal stands below them, looking as before. The [tracker](website-progress-tracker.md) has the pictures, each acceptance point and the comparison with the portal.

**Checks:** 1,024 unit, 994 database and 290 browser tests passed, 1 skipped. The database tests ran before the changes after the first look, which touch only the slider. In Safari's engine 51 header, search and slider tests passed, 3 were skipped, and the known keyboard test of the menu failed, as in W02. Formatting, lint, types, build and the check for secrets were clean. The staging rehearsal did not run, because nothing about the server or the settings changed.

**Not verified:** a real phone, a screen reader used by a person, Firefox and Safari itself.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** whether a small pause button comes back, which WCAG 2.2.2 asks for; larger photographs for wide screens; the name "Charter Chapter" on slide 5; approved words for `/about` and `/leadership`, where two slides lead. D01 before 1 January 2027 is still the most urgent.

**Next step:** W05, introduction and impact. It needs figures that somebody confirmed.

## 28 December 2026: W03 search of the public website

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change.

**Done:** search in the header and at `/search`, over a written list of public content and the public events. The [tracker](website-progress-tracker.md) has the searches that were tried, the proof about private data and each change to a file or test of the portal.

**Checks:** 1,023 unit, 994 database and 257 browser tests passed, 1 skipped, and the staging rehearsal passed. In Safari's engine 21 of 22 header and search tests passed: Tab does not reach the menu links there, as in W02. The first full run had two database failures, caused by rows that the new test left behind. The test was corrected and all database tests ran again. Formatting, lint, types, build and the check for secrets were clean.

**New look, the same day:** the product lead asked for a blue circle around the icon and a dark see-through panel of 400 pixels. The tracker has the details and the checks.

**Not verified:** a real phone, a screen reader used by a person, and Firefox.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** approved words for membership benefits and the pages in preparation. D01 before 1 January 2027 is still the most urgent.

**Next step:** W04, the homepage hero and slider, after its plan is approved.

## 27 December 2026: W02 header and navigation of the public website

**Built and tested on this computer only, on the branch `public-website`.** Nothing was deployed, sent or pushed. No new package, setting or database change.

**Done:** a header with two rows that stay in view, menus for About Us, Membership and Resources, and nine pages that say they are being prepared. "Portal" stands beside the logo on `/sign-in` only. Pages behind the sign-in keep the header of the portal. The [tracker](website-progress-tracker.md) has the acceptance table, the comparison with the portal and each change to a test.

**Checks:** 994 unit, 987 database, 216 browser and 27 Safari-engine tests passed, 1 skipped. Formatting, lint, types, build, secrets, migrations and the staging rehearsal were clean. The first full run had two unit failures and four findings of the check for secrets. All were corrected, and what they touch ran again.

**Not verified:** a real phone, a screen reader used by a person, Firefox, the social pages themselves, and the menu by Tab in Safari.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions made:** the product lead confirmed two changes that go further than the plan: the website header on the sign-in, password and activation pages, and the one address that the check for secrets lets pass.

**Decisions needed:** D01 before 1 January 2027 is still the most urgent.

**Next step:** W03, the website search, after its plan is approved.

## 27 December 2026: W01 audit and plan of the public website

**Only papers changed.** The [plan](website-development-plan.md), the [route register](public-route-register.md), the [content register](content-migration-register.md) and the [tracker](website-progress-tracker.md) are new or moved. The public pages of icfnigeria.org were read, and nothing was copied from them.

**Checks:** 989 unit tests passed, none failed. Formatting, lint and the check for secrets were clean, and the comparison with `portal-baseline-w00` shows no change to code, tests, settings or database. The database and browser tests were not run again, because nothing they check changed since the baseline.

**Findings that matter to the portal:** the website of today asks for payment before approval, and the portal does not (D02, D03, D10). It shows 55 members publicly, and the portal shows none (D05, D21). Production keeps applications and events closed until their rules are approved.

**Decisions needed:** the four questions in section 5 of the plan. D01 before 1 January 2027 is still the most urgent.

**Next step:** W02, once the plan is approved.

## 27 December 2026: W00 the portal is protected before the public website

**Only papers were added.** No code, test, setting, package or database changed. Nothing was deployed, sent or pushed. Work on the website continues in [its own tracker](website-progress-tracker.md).

**Done:** the [preservation policy](portal-preservation-policy.md), its short form in `AGENTS.md`, the [audit](website/w00-audit.md) and [decision 46](decisions/0046-public-website.md). The local tag `portal-baseline-w00` marks commit `044eeda`. The local branch `public-website` holds the website, and `main` stays the portal.

**Verified on this computer (developer checks only, invented data), on `044eeda` before any change:** 989 unit, 987 database and 226 browser tests passed, none failed, 1 skipped. Formatting, lint, types, build, secrets and migrations were clean. The rehearsals were not run again: they passed on the same code in P30-B.

**Not verified:** nothing about the website, which does not exist yet.

**Open defects:** unchanged: DEF-39-01, DEF-39-03 and DEF-35-15.

**Decisions needed:** the product lead: new lines in the list of open pages (F1), and new checks for the new homepage (F3). The Board: whether the website is in scope (F10). D01 before 1 January 2027 is still the most urgent.

**Next step:** the brief and the plan of W01, after those answers.

## 27 December 2026: P30-B the sign-in page, the footer, Support and two legal drafts

**Built and tested on this computer only. Both releases stay No-go, and no owner has accepted anything.** Nothing was deployed, sent or pushed, and no real data was used. No new package. **The terms and the privacy policy are drafts. ICF Nigeria has approved neither.**

**Done:**

- **Sign-in page:** the approved networking photograph (`ICF_01_Networking_1800x1500.webp`) covers the whole left half under a shade of exactly 70 percent. The right half is `#24272B`, with the blue box unchanged. The halves stand on top of each other on small screens.
- **Footer on every page:** Support, Terms & Conditions and Privacy, open without signing in, and the current year.
- **Support:** answers in 12 categories, and a form. A question goes by email to one address, `SUPPORT_EMAIL`. Without that address, or without email, the page says that the form is not open. The portal erases the words once the email has gone.
- **Terms (19 sections) and privacy policy (20 sections):** they describe what the portal does, and mark each open policy "To be decided". Production shows "Not published yet" until an approval is written into `src/app/legal.ts`.
- **Database:** migration 0029 adds one table. It was applied to the development and test databases only.
- See [decision 45](decisions/0045-support-and-legal-pages.md) and the [evidence, with pictures](evidence/p30b/README.md). Cases UAT-1A-86 to UAT-1A-88 are new. The Word copies (not in Git) of the member guide, the handover papers, the privacy pack and the release papers are up to date.

**Different from the page before:** the heading is "Welcome back" instead of "Sign in", and a password can be shown. The brief lists both, and neither existed. It also lists "Remember me" if there is one. There is none, and none was added.

**Verified on this computer (developer checks only, invented data):** the second complete run of `npm run uat`: 977 unit, 986 database and 226 browser tests and 113 rehearsal checks passed, none failed, 7 skipped with reasons. 84 cases passed, 18 are blocked and 5 need a person. The build of commit `8f606d2` worked on the changed database. The sign-in page was measured at nine sizes from 1920 to 320 pixels.

**The first complete run had 6 failures, none of them in the portal:**

- Three tests compare the papers with the record of the run before, which did not know the new cases yet.
- The sample data had no row for the new table. One was added.
- One browser test and the operations rehearsal start a server with the settings of this computer. The practice address for support is refused there, as it should be. Both now leave it empty. What they check did not change.

**After that run,** all 989 unit tests ran again. The first time, `module-boundaries.test.ts` failed while lint, types and formatting ran beside it. It passed alone and in a second run of all 989. It has a limit of 30 seconds, so the busy computer is the likely cause, but the output was not kept.

**Rules broken on purpose:** 14, among them drafts shown in production, an approval that nobody gave, a form that is open without email, no limit on questions, and words kept after sending. Tests noticed all of them.

**Not verified:** a real phone with its keyboard open, a screen reader used by a person, Firefox, email to a real support address, and anything on a server. No legal adviser has read the drafts.

**Limits:** on servers the support form stays closed until D18 and D20. Staff cannot count open questions in the portal (OPS-10). The footer says "ICF Nigeria", because the full legal name is not confirmed.

**Open defects:** DEF-39-01 (major, by decision of the product lead unchanged), DEF-39-03 and DEF-35-15 (minor).

**Decisions needed:** **D01 before 1 January 2027.** For these pages: D20 (support address and who reads it), D18 (email), D21 (privacy lead, periods, lawful bases), approval of the terms by ICF Nigeria and its legal advisers, and the full legal name and address.

**Suggested next step:** ICF Nigeria and its legal advisers read the two drafts. The product lead opens the accounts for staging, as in the entry below.

## 27 December 2026: S1 a staging copy, prepared on this computer

**Prepared and rehearsed on this computer only. No staging exists.** No server, address or email account was bought or connected, and nothing was deployed, sent or pushed. Both releases stay No-go. No database change and no new package.

**Done:**

- **[Decision 44](decisions/0044-temporary-staging.md):** staging may run for a time in the developer's company account, with invented records and people who agreed to test.
- **Email:** a connection to Resend, for staging only. Production refuses it until D18. A message goes only to an address in the list of testers. Optional messages are not sent.
- **Closed to the public:** staging does not start without a password for the site, asks for it before every page, and says "Practice copy" on each one. Only the health address and the fixed files of the design answer without it.
- **Draft features** can be opened on staging. Production refuses each of them by name, as before.
- **Files for a server** in `deploy/server`: address and certificate, restart, nightly backup, a look every five minutes, and logs that end after four weeks.
- **[Guide](handover/staging.md)** from an empty server to the first two testers. `npm run rehearse:staging` practises it with a pretend email service, and is now part of `npm run uat` and of the checks. Case UAT-1A-85 is new.

**Corrected on the way:**

- **DEF-S1-01:** when the message with the link for a changed address was tried again, it held another link. An email service refuses that as a different message. The link is now the same each time.
- The framework cuts off a request above 10 MB without a word once the password check covers uploads. The limit is now 11 MB, and a test sends a file of 10 MB and compares what arrives.

**Verified on this computer (developer checks only, invented data):** the second complete run of `npm run uat`: 960 unit, 978 database and 211 browser tests and 113 rehearsal checks passed, none failed, 7 skipped with reasons. 81 cases passed, 18 are blocked and 5 need a person. The build of commit `4856274` worked on the same database.

**The first complete run had 7 failures.** Six tests looked for the record of the staging rehearsal, which that run was the first to make. The seventh, in `tests/e2e/account.spec.ts`, starts staging without a password for the site, and was refused for that reason before the one it checks. It now gives a password. What it checks did not change.

**Rules broken on purpose:** 17, among them a site without its password, an email to somebody who is not a tester, Resend in production, a draft fee in production, and the owner's login given to the portal. Tests noticed all of them.

**Not verified:** the files for a server, because no Linux computer or Caddy was available, and the real Resend, which was built from its public description. A tester with a real address has not used it.

**Not possible on staging:** paying (D09), so no membership becomes active there, and everything that needs a file (D19).

**Open defects:** DEF-39-01 (major, by decision of the product lead unchanged), DEF-39-03 and DEF-35-15 (minor).

**Decisions needed:** **D01 before 1 January 2027.** Resend keeps the text of messages for 30 days in the United States: that belongs to D18 and D21, and testers must agree to it first.

**Suggested next step, not approved yet:** the product lead opens the accounts for a server, an address and email. Then one exact commit is approved for staging.

## 27 December 2026: P30-A joining, the application form and the first sign-in

**Built and tested on this computer only. Both releases stay No-go, and no owner has accepted anything.** Nothing was deployed, sent or pushed, no real data was used, and live payments stay off. No new package.

**Done:**

- **Sign-in page:** ways to apply, to activate an account and to replace a password, and a note that chapter membership is separate from ICF Global. "Apply for Membership" is also in the menu and on the homepage. It says "Not open yet" where applications are closed.
- **New person:** name and email first, then the emailed link, then a password.
- **Application form:** five steps with progress. The questions are the same, because D05 is undecided. Older drafts still open.
- **Applicant's page:** date, status, messages, invoice and contact. Application, payment and chapter membership are shown apart.
- **Membership’s review page:** after an approval, a link to the member record, and the proposed tier or the reason why none can be given.
- **Existing member without an account:** asks, confirms the email and enters the Membership list. The Director answers with the invitation that already existed. The public answer is always the same.
- **Database:** migration 0028 adds one table. It was applied to the development and test databases only.
- See [decision 43](decisions/0043-joining-and-first-sign-in.md) and the [evidence, with pictures](evidence/p30a/README.md). Cases UAT-1A-83 and UAT-1A-84 are new. The guides for members and Membership are up to date, also as Word copies (not in Git).

**Different from the brief, approved with the plan:** the password comes after the email link. The portal never matches a person to a record by itself. An exemption does not activate a new member (D03, D07).

**Verified on this computer (developer checks only, invented data):** the last complete run of `npm run uat`: 942 unit, 977 database and 211 browser tests and 101 rehearsal checks passed, none failed, 7 skipped with reasons. 80 cases passed, 18 are blocked and 5 need a person. The build of commit `6998e0d` worked on the changed database.

**Four complete runs before it had failures:** 9, 4, 4 and 3.

- One was a fault of the portal: a damaged activation request got the answer 500. It is corrected.
- The others of the first run were tests and lists that did not know the new pages yet, records of the run before, and one slow start.
- In the second and third run WebKit showed a page later than the 5 seconds that a test allows. Measured under load, the page came 12 times of 12, in WebKit after up to 5.7 seconds. The complete run now tests WebKit last and alone. No test or limit was changed for this.
- Three tests judge the results of the run before, so they failed once more after that was corrected.

**Rules broken on purpose:** 10, among them a request shown before its email is confirmed, an answer that shows whether an account exists, a person who answers their own request, a link that never ends and a skipped step. Tests noticed all of them.

**Not verified:** anything on a server, with a real email or payment service, by an owner or with a screen reader. `npm run test:e2e` still runs all browsers beside each other, so the slow page test can fail there on a busy computer.

**Open defects:** DEF-39-01 (major, by decision of the product lead unchanged), DEF-39-03 and DEF-35-15 (minor).

**Decisions needed:** **D01 before 1 January 2027.** For this journey: D03 and D07 (tiers and exemptions), D05 (questions), D06 (Chapter ID), D09 (payments), D18 (email) and D21 (privacy notice), and the support contact. Invitations stay refused on servers until the totals of the import are signed.

**Suggested next step:** the staging plan, which is not approved yet.

## 26 December 2026: P40 the final comparison, and both releases held

**Release 1A: No-go. Release 1B: No-go. Both are held, and nobody of ICF Nigeria has signed or decided anything.** Nothing was deployed, sent, bought or pushed, and no real data was used. How the portal works did not change.

**Done:**

- **[Comparison](release-comparison.md)** of the 12 sections of the proposal and all 81 requirements: 0 delivered and verified, 60 built but not accepted, 21 blocked, 0 deferred. Eight services outside the portal are named, none connected. It is worked out from the other records, and `npm run readiness` refuses a claim that they do not support.
- **[Decision](release-decision.md):** ten conditions, all open, with the open defects and who signs.
- **[Release notes](release-notes.md), [evidence index](release-evidence.md), [launch checklist](release-launch-checklist.md)** and a **[sign-off pack](release-sign-off.md)** with one page for each person.
- **[Release 2](release-2-proposal.md):** five subjects for the Board, on a page of their own. A test keeps them out of the requirements and the cases.
- The President, the Secretary and the ratified approvers of certificates now sign too: six people for each release. Case UAT-1A-82 is new.
- **For ICF Nigeria:** four Word copies in `docs/release-pack/` (not in Git). They replace the Board paper of P25 there.
- See [decision 42](decisions/0042-final-comparison.md).

**Stricter than planned:** the plan counted three requirements without any pass. The comparison calls 21 blocked, because a part of their own words needs a server, an account, a name or an approval, also where the rest is built. Example: the check of a payment with Paystack.

**Verified on this computer (developer checks only, invented data):** one complete run of `npm run uat`: 930 unit, 965 database and 201 browser tests and 101 rehearsal checks passed, none failed, 7 skipped with reasons. 78 cases passed, 18 are blocked and 5 need a person. The restore and the way back were practised again in it, with the build of commit `31c8e79`.

**Rules broken on purpose:** 12, among them something delivered without acceptance, a practice Zoom called connected, something deferred without a decision, a Release 2 idea in the register, "100% complete", a launch step without permission and a decision changed by hand. Tests noticed all of them.

**Corrected during the work:** the rule for a Go asked for four signatures. With six people in the list, two could have been left out. It asks for six now. An older test noticed it. A first version of the comparison judged every test again for each requirement and ran for minutes. It does so once now.

**Not verified:** anything on a server, with a real service, by an owner or by an independent reviewer.

**Open defects:** DEF-39-01 (major, by decision of the product lead unchanged), DEF-39-03 and DEF-35-15 (minor).

**Decisions needed:** **D01 before 1 January 2027.** Then D26, D16 and D21 (approval and names), D17 to D19 and D09 (services), and the rules on the [Gate 0 sheet](gate-0.md).

**Suggested next step:** ICF Nigeria decides D01 and names its people. After D17 and D18, connecting the services and a staging copy, each as an approved step of its own.

## 26 December 2026: the backup without a storage service, and whom a locked-out member contacts

Nothing was deployed, sent or pushed, and no real data was used. No database change.

**Done:**

- **DEF-39-02 is corrected.** Without a storage service the backup keeps every record. If the records name files that nobody can reach, the backup is kept, the command ends with an error and the number of missing files, and the monitor raises an alert.
- **DEF-39-01 stays open, by decision.** The sign-in page now tells members who lost the phone and the backup codes to contact Membership, and staff and Board to ask the President or Secretary. The product lead did not approve a reset for members, so Membership can answer but cannot reset. Guides, support runbook and [known limits](handover/known-limits.md) say so.

**Verified on this computer (developer checks only, invented data):** one complete run of `npm run uat`: 2,181 passed, none failed, 5 skipped with reasons. 77 cases passed (among them UAT-1A-70), 18 are blocked and 5 need a person. Both releases stay **No-go**. The P39 build worked on the present database. With the settings of staging a backup was made, checked and restored, and was identical: see the [record](evidence/p39/setup-and-restore.md).

Afterwards 3 of the 924 unit tests failed while the other checks ran beside them: two ran out of time, and one counted what a late one left. Alone, all 924 passed. No limit was changed.

**Rules broken on purpose:** 2, the old behaviour and missing files that are not counted. Tests noticed both.

**Not verified:** a real server, and a backup of files from a storage service (D19).

**Open defects:** DEF-39-01 (major), DEF-39-03 and DEF-35-15 (minor).

**Decisions needed:** **D01 before 1 January 2027**, then as under P39.

**Suggested next step:** P40.

## 26 December 2026: P39 guides, training and technical handover

**Nobody has been trained, nobody has signed, and no second engineer has followed the papers.** Nothing was deployed, sent or pushed, and no real data was used. How the portal works did not change.

**Done:**

- **[Guides](guides/README.md)** for members, Membership, Finance, Education, Secretary, President, Board and super admin, with 31 pictures of invented people. `npm run guides:pictures` takes them again.
- **Six new runbooks:** [verification](runbooks/verification.md), [dues and receipts](runbooks/dues-and-receipts.md), [attendance](runbooks/attendance.md), [certificates](runbooks/certificates.md), [minutes](runbooks/minutes.md) and [support](runbooks/support.md). The older ones stay.
- **[Technical handover](handover/README.md):** where to start, [staging from nothing](handover/staging.md), [settings](handover/settings.md), [accounts and owners](handover/accounts-and-owners.md) by name of service only, [known limits](handover/known-limits.md), and a [change log](../CHANGELOG.md). README, contracts and architecture were out of date and are corrected.
- **[Training](training/README.md):** 26 scenarios with a trap in each, a trainer's plan and an empty sign-off sheet.
- **[Measures](handover/measures.md):** 11 measures with owner, source and day of comparison. Every starting figure says "Not recorded".
- **For ICF Nigeria:** ten Word copies in `docs/handbook-pack/` (not in Git).
- See [decision 41](decisions/0041-guides-and-handover.md).

**Practised in clean copies, with database servers of their own:** the README, staging from nothing, a backup and a restore. See the [record](evidence/p39/setup-and-restore.md).

**Found, and not changed, because each changes how the portal works:**

1. **DEF-39-02, major: no backup can be made on a server.** Without a storage service the command stops before it saves the records. The rehearsals of P37 used the settings of this computer.
2. **DEF-39-01, major: a member can stay locked out** after losing the phone and the backup codes. The reset covers staff and Board accounts only.
3. **Nobody can sign in on a server before an email service is connected** (D18), because the first officers get their password by an emailed link.
4. DEF-39-03, minor: a button on "Minutes and decisions" breaks the word "Download".

**Verified on this computer (developer checks only, invented data):** two complete runs of `npm run uat`, both kept in the [register](uat-register.md). The second passed: 914 unit, 964 database and 201 browser tests and 98 rehearsal checks, none failed, 5 skipped with reasons. 77 cases passed, 18 are blocked and 5 need a person. Both releases stay **No-go**. The P38 build worked on the present database.

**The failure of the first run:** 1. A test that loads the whole lint program ran out of its 30 seconds while the Word papers were made on the same computer. Alone it passed three times out of three. Its limit did not change.

**Also corrected during the work:** the new picture command did not pass the build in a clean copy, which the practice found.

**Rules broken on purpose:** 12, in a copy: a renamed button, a wrong word, a missing page, one page too many, a wrong role, an unused picture, two dead links, a forgotten endpoint, a forgotten setting, an invented starting figure and a new permission. Tests noticed all of them.

**Not verified:** a real server, a second engineer, any person using a guide, and the picture command on staging (it was tried against another address on this computer). The test finds a word anywhere in the program, not on the right page.

**Decisions needed:** **D01 before 1 January 2027.** For the first staging: D17 and D18. For training and support: D16 and D20. For the starting figures: D16 and D29. From the product lead: whether to correct the two major defects.

**Suggested next step:** correct DEF-39-02 and DEF-39-01, then P40.

## 26 December 2026: P38 the move to the portal, prepared and rehearsed

**No real record was used. Nothing was imported, sent, opened, deployed or changed at a domain.** Every step of the move is a No-go today, and nobody has signed anything.

**Done:**

- **[Cutover runbook](runbooks/cutover.md),** rewritten: the order of the day with a person and a reason to stop at each step, who holds which account, rows that wait, invitations in small groups, watching, when and how to go back, and what members do without the portal. Names, days and limits say "to agree".
- **Four permissions:** address, import, invitations and live payment each have their own items and signature. See [what is confirmed](cutover-readiness.md): 13 items, none met.
- **`npm run check:cutover`** reads a database and says what speaks against a step, prints the totals to compare, and says whether going back would lose what people did. It changes nothing. Once Release 1A is in use it refuses each of its parts by name.
- **Invitations are closed by default,** and staging and production refuse to open them. Before, somebody could be invited before the totals were signed.
- **For ICF Nigeria:** a Word paper with the checklist, the way back and the go or no-go, in `docs/migration-pack/` (not in Git). Unsigned.
- See [decision 40](decisions/0040-the-move-to-the-portal.md).

**Rehearsed on this computer, invented data:** [the whole day](evidence/p36/cutover.md): first import, encrypted backup and test restore, final files with new, changed and missing people, a total that is one naira wrong, the way back, a second attempt with the same result, the January register, totals worked out by hand, two invitations, a fault found too late, and refused repeats.

**Corrected:** the old runbook said that a setting opens the import in production. It does not: the code refuses it, and that stays so until a change of its own is approved. The portal also did not tell anyone about a member who is missing from the newest Master List. The totals now do. An alert right after a start says that the worker has stopped, because it marks itself once a minute: the runbooks now say to wait two minutes.

**Verified on this computer (developer checks only, invented data):** two complete runs of `npm run uat`, both kept in the [register](uat-register.md). The second passed: 851 unit, 964 database and 201 browser tests and 98 rehearsal checks, none failed, 5 skipped with reasons. 76 cases passed, 18 are blocked and 5 need a person. The P37 build worked on the present database. The papers' own tests passed right after it.

**The failures of the first run:** 3. Two tests asked for the report of the new rehearsal, which that same run wrote only later. In the third, two renewal tests had chosen the same invented year by chance, and the database rightly refused a second set of approved dues. Each now has years of its own. No check was weakened.

**Rules broken on purpose:** 12, each in a copy. Tests noticed all of them at once.

**Not verified:** a real server and its times, real lists, locking the old lists (none is known), real email, Paystack (its connection is not built, D09), Zoom, and the domain. Staging cannot practise invitations until the approved change exists. No owner has performed a case.

**Decisions needed:** **D01 before 1 January 2027:** without it there is no approved route to fall back to. For the import: D04, D06, D16, D17, D18, D19, D20, D21 and D32. For live payment: D09. For the screens: the Board's nominee.

**Suggested next step:** ICF Nigeria reads the Word paper and answers the decisions. No real move can start before that.

## 26 December 2026: P37 environments, checks, backups and alerts

**Nothing was deployed, bought, pushed or sent.** No staging address exists. CI has never run on a server.

**Done:**

- **Environments:** each database names the environment it belongs to, and the portal, worker, migration, backup and monitor refuse another one (migration 0027, applied to the development and test databases here). Settings for staging and production are prepared without secrets. Every practice switch was tried in production and refused.
- **Backups:** one command makes an encrypted copy of every record and private file and checks it. Another restores it into an empty place only. Nothing old is removed until ICF Nigeria sets a period.
- **Alerts:** 17 kinds, each with what to do first and who does it. They hold no personal details.
- **Secrets:** `AUTH_SECRET` can be changed without locking officers out. It needs a short stop.
- **CI:** now also stops a database change that can lose records until a person has written why it is safe, searches for secrets and real addresses, and practises a backup and restore. See the [record of its steps](evidence/p36/ci-steps.md).
- **Releases:** no program deploys. `npm run check:release` lists what speaks against a release.
- **For ICF Nigeria:** a [comparison of hosts](hosting-options.md) with prices, and guides for [backups](runbooks/backups.md), [secrets](runbooks/secrets.md) and the [web address](runbooks/web-address.md). See [decision 39](decisions/0039-environments-backups-and-alerts.md).

**Rehearsed on this computer, invented data:** a restore into an empty place, with every record, rule and file identical; four bad restores, all refused; 14 of the 17 alerts, each caused and then over; a change of the secret; the outage of the payment provider and the database; and the P36 build on the present database. Reports: [backups and alerts](evidence/p36/operations.md), [recovery](evidence/p36/recovery.md).

**Faults found and fixed:** a broken database address stopped the start without naming the setting (minor), and the new monitor at first missed errors that the web framework writes in its own form (major, never released). An alert about a full disk fired with 1.1 TB free, so it now also needs little space left.

**Verified on this computer (developer checks only, invented data):** three complete runs of `npm run uat`, all kept in the [register](uat-register.md). The third passed: 820 unit, 959 database and 200 browser tests and 66 rehearsal checks, none failed, 4 skipped with reasons. 71 cases passed, 17 are blocked and 5 need a person. Both releases stay **No-go**. The papers' own tests passed right after it. Format, lint, types, build, the two new checks and `npm audit` (0 known vulnerabilities) are clean, also in a clean copy with a fresh install.

**The failures of the first two runs:** the first had 3. A list of protected tables did not know the new one. A test of invented accounts on a server was stopped earlier by the new environment rule, so that rule now has its own proof with a database of staging. A test in WebKit ran out of time. The second had 2, both out of time, with every check inside them passed: the whole computer was slower, by 30% in tests that never open a page. A browser test may now take 60 seconds instead of 30 as a whole. The limits of its single checks did not change, except one wait for a redrawn page, now 15 seconds as in the others. Between the runs one more fault was found and fixed: a record with an impossible file name made the whole backup fail (major, never released).

**Rules broken on purpose:** 17, each in a copy. Tests noticed 15 at once. For the other two the tests were too weak: a part taken from another backup, and an old incomplete backup while there are fewer than three whole ones. Both tests were strengthened and now notice.

**Needs a person's look:** four older migrations (0017, 0022, 0023, 0024) remove or bypass a rule while they run. They are recorded with the reasons in `db/reviewed-migrations.json`, written by the developer. No server has run them.

**Not verified:** a real server, its schedule, TLS, a backup in another place, a real email or an alert that reaches a person, and real storage, whose files the backup does not cover yet. The step `setup:local` of CI was not run here, because it would replace the passwords of the local databases. The alerts for Zoom, the disk and the certificate were tested apart, not in the rehearsal.

**Decisions needed:** **D01 before 1 January 2027.** D17: the host, the address and who may change the domain. D18 and D19: email, storage and scanning. D20: how much may be lost, how long the portal may be away, who gets the alerts, and **two people who keep the backup key**. D21: how long backups are kept, and data outside Nigeria. D16: the independent reviewer.

**Suggested next step:** P38, the authorised move of real records. It cannot start with real data before D06, D16, D17 and D21. A plan and a rehearsal can.

## 26 December 2026: P36 acceptance tests for every requirement

**Done:** each of the 81 requirements has at least one acceptance case. A case runs, or says in plain words why it cannot and who must act. There are 88 cases, 69 for Release 1A and 19 for Release 1B. See the [register](uat-register.md).

- **New journeys:** a new person without a Global ID from application to active member; an existing member who claims a record, renews and pays; three separate statuses of one person; and every download, asked for by a visitor and 13 roles.
- **The run:** `npm run uat` makes databases and a folder of its own and removes only those. It covers all unit, database and browser tests, the move of records, and the recovery: killed jobs, a silent provider, a stopped database, a restore, and the previous build (P32) on the present database.
- **The register:** expected and seen results, invented records, screenshots, wrong-role checks, defects with owner, and every failed, skipped or repeated test. Failures of earlier runs stay in it.
- **Papers for the owners:** five Word packs with space for their own result, and a go/no-go list for each release. Both say **No-go**.

**Faults found and fixed,** each written down first:

- **In the portal (major):** on a slow device, the message after a decision could be lost, because it waited only two seconds for the page. The decision itself was saved. It now waits as long as needed.
- **In the checks:** a restored database was called different when it was the same (sorting); a test measured a page before its totals had arrived; a failure in the set-up of the database tests was not noticed; and the register could show "Passed", or "not blocking", beside a failed test.

**Verified on this computer (developer checks only, invented data):** the whole run, the third complete one: 734 unit, 922 database and 200 browser tests and 28 rehearsal checks passed, none failed. 66 cases passed, 17 are blocked and 5 need a person. Skipped, with reasons in the register: high contrast in WebKit, which it cannot imitate, and three tests that compare the papers with the results, which ran right after the papers were written and passed. The first complete run had 5 failed tests and the second had 1; both stay in the register. Format, lint, type check, build and `npm audit` are clean. The usual `test:e2e` passed on the shared test database too: 200 passed, 1 skipped. The usual `test:integration` had one failure of 923: a test of events read the clock twice, and a minute passed in between. It now counts from the event itself, with the same exact check, and its file passed three times. That line changed after the recorded run. A unit test that starts the linter ran out of time twice while other heavy checks ran beside it, and passes alone in 3 seconds.

**Rules broken on purpose:** 15, each in a copy of the project: activation without a Chapter ID or full payment, a forged payment notice, the same import and attendance file twice, approving one's own minutes or handover, one person approving twice, somebody else's certificate, too little attendance, an expired Global ID, sessions that stay after a handover, an open download, and two rules of the register. A test failed each time. The corrected restore check still notices one changed rule or record.

**Tests changed, none weakened:** size and keyboard tests now wait for the whole page. The slow page test asks for more than before.

**Not verified:** real Paystack, Zoom, email, storage and server, encryption, and real phones. No owner has performed a case, so acceptance stays "Not run" for every requirement. This is a rehearsal by the developer, not acceptance.

**Open defect:** DEF-35-15, minor: a few buttons in phone lists sit on the left.

**Decisions needed:** **D01 before 1 January 2027.** D06: without a Chapter ID format no new person can become active. D09, D13, D16, D17 to D21, and the owners' own tests.

**Suggested next step:** P37. The product lead approved its plan on 26 December 2026.

## 26 December 2026: P35 accessibility, screen sizes and speed

**Done, review:** every page of 11 roles and the public pages, at 320, 390, 768 and 1440 pixels, in Chromium and in WebKit (the engine of Safari). The [review](accessibility-review-p35.md) has 16 defects with their corrections, the measured speeds and what was not checked. 15 are fixed. One minor one is open: a few buttons in phone lists sit on the left.

**Fixed, the most important:**

- After a decision the item left the page, and the message with it. The page now says what happened, and the keyboard goes there.
- Places for messages exist before there is a message, so that screen readers follow them. A refused form goes to the field that it is about.
- No page is wider than a 320 pixel phone, also with double text size, wide text spacing and long names.
- "Loading…" on slow connections, with a way to try again. A lost connection never claims that nothing was saved. An answer that arrives before the page is redrawn is told in words.
- Long lists have pages, or say where they stop.

**Speed, measured on a simulated phone:** the main content appeared after 0.8 to 1.1 seconds on slow 4G and 1.9 to 3.7 seconds on a very slow connection. The home page went from 5.6 to 3.7 seconds there. With 10,000 invented members the slowest page took 0.3 seconds on the server (middle value). These times are ours: ICF Nigeria has not agreed any (D20).

**Added:** WebKit as a second test browser, a download for developers. No migration, package, service or setting. See [decision 38](decisions/0038-loading-messages-and-caching.md).

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 732 unit tests (4 new), 922 database tests (1 new), 197 browser tests (33 new, most of them in WebKit; one is skipped there, because WebKit cannot imitate high contrast) and build. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan: 824 scans, no violation. `npm audit` found 0 known vulnerabilities earlier the same day, and no package changed since. Its server did not answer at the very end. 15 corrections were broken on purpose, and a test failed for each.

**Tests changed, none weakened:** two tests looked for the only message area of a page and now look for its words. The page after a decision may take 15 seconds to redraw in the test, because WebKit once needed 5.8 beside heavy tests.

**Not verified:** real phones, Firefox, a real slow network, and a screen reader used by a person. A [script](accessibility-script.md) for that person is ready. This is not a certificate of WCAG 2.2. The website of TACE Global was not found, so the comparison used our own written direction only.

**Decisions needed:** **D01 before 1 January 2027.** D20: agreed times and numbers. D16: the independent reviewer. The Board's nominee must approve the screens (UX-03). Someone who uses a screen reader is needed for the script. D21 and D17 to D19 stay open.

**Suggested next step:** P36.

## 26 December 2026: P34 security and privacy review

**Done, review:** the code and settings of everything up to P33 against the [threat model](security.md). The [register](security-review-p34.md) has nine defects, each with its severity, how to repeat it, its correction and its test. All nine are fixed. The developer did this review, so it is not independent (D16).

**Fixed, the two major ones:**

- Limits for each network address could be passed by claiming another address, unless the host happened to replace a header. The address is now found past the host's own servers.
- A server could use a database connection without encryption. It now refuses to start.

**Fixed, the others:** a database login with too many rights is refused at the start; unused links to choose a password are stored as fingerprints; requests of any size at sign-in and in six downloads; wide formula signs; pages fetched ahead without script protection; text of errors in the server's console; build steps that were not fixed to one version. See [decision 37](decisions/0037-server-safety-rules.md).

**Done, privacy:** a [draft for the privacy lead](privacy.md), also as a Word pack for ICF Nigeria: the personal data, the steps for requests and deletion, checklists for suppliers and for who decides, and 15 questions. It quotes the Act of 2023 and the directive of 2025 from their official texts. It is not legal advice. No period for deletion was switched on.

**Added:** the setting `TRUSTED_PROXIES`. Staging and production do not start without it. No migration, package or service. Twelve indirect packages moved to newer versions of the same major version.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 728 unit tests (8 new), 921 database tests (10 new), 164 browser tests (2 new) and build. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of the same pages as in P33: 824 scans, no violation. `npm audit`: 0 known vulnerabilities. Each correction was broken on purpose, 13 in all, and a test failed each time.
All files ever committed were searched for secrets, and everything two servers wrote during the browser tests for personal data: none.

**Tests repaired, none weakened:** the tests of payment notices and one of certificates used random words as network addresses. The portal now counts such senders as one unknown sender, so the tests use real shapes of addresses.

**Not verified:** encrypted connections with a real certificate, encryption of the stored database, files and backups, a real scanner, any server, and an attack from outside.

**Open risks, accepted for now:** six in the register. The first: whoever knows an officer's address can keep that account blocked, because three wrong passwords block it for 15 minutes.

**Decisions needed:** **D01 before 1 January 2027.** D21: the privacy lead and the 15 questions. An impact assessment may have to be filed before the first real record. D16: the independent reviewer. D17, D18, D19: host, email, storage and scanning.

**Suggested next step:** P35.

## 26 December 2026: P33 Board overview, notices to members and member resources

**Done, Board overview:** totals in four parts: Membership, Finance, Education and Governance. New are handovers and decisions that are open or late. Each figure says what it counts and for which days. Read-only, without links to records and without downloads. A percentage about fewer than five people is not shown, also not on the Measures page for Board viewers. See [decision 36](decisions/0036-board-totals-notices-and-resources.md).

**Done, notices:** Membership writes a notice for active, lapsed or pending members. The writer sees the exact words, how many would get it and who is left out. The President or the Secretary approves, never somebody who worked on it. It goes out on approval or on a chosen day, and can be cancelled until then. The list of people is made again when it goes out, and each person is checked once more before their email. It stops itself if over a tenth more people would get it than were approved. One optional reminder goes only to people who have not opened it.

**Done, resources:** a PDF or a web address for members whose membership is current, after somebody else approved it. Members see no link until there is one. No content was added.

**Scope:** general notices were held out of the proposal's scope. The product lead approved them with the P33 plan, and decision 36 records it.

**Not built, on purpose:** news or promotion, a choice for optional messages, and notices to people who have not paid (dues reminders exist).

**Added:** migration `0026` with two tables, applied to the local development and test databases; the settings `NOTICES_MODE` and `RESOURCES_MODE`; seven permissions, one kind of private file, six messages and three pages. No package or service. Staging can rehearse a notice but never sends one. Production refuses to start with either setting open until D21, D23 and D24 are answered. No message went to a real person.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 720 unit tests (17 new), 911 database tests (24 new), 162 browser tests (3 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of every page of ten roles and the new pages at four sizes: 824 scans, no violation. Screenshots are in `docs/evidence/p33`.
Seven rules were broken on purpose, one at a time (own approval, the stop when it grew, the check before the email, two workers, a removed document, the reminder, small percentages), and tests failed each time. A notice to 2,000 invented members was made in about 3 seconds.

**Repaired, payment page (from P18):** a member who came back in the moment between the provider's confirmation and our record read "confirmed" and the page then stood still. The payment itself was recorded. The page now looks again for up to a minute. One run of the acceptance suite failed on this. No test forces that moment.

**Tests repaired, none weakened:**

- The dashboard test that ran out of time in P32 did so again. The repair in P32 had no effect: PostgreSQL skips a refresh of its statistics for a role that does not own the tables. The owner now does it. With the records of all other tests in place it takes 9 seconds of its 30.
- The test of failed jobs waited behind all messages that other tests had left. Its message now goes first.
- Three tests passed only if other files ran before them, and one asked for a list that another answer had just closed. All 31 files of database tests now also pass one at a time.
- One test failed when a random address began with "20000", which it took for an amount.

**Upgrade from P32, rehearsed:** the migration left every existing row unchanged. The code of P32 then ran on the new database, and all 887 of its tests passed.

**Not verified:** acceptance by the President, the Secretary, the Membership Director or the Board, any server, a real email service, a real phone, and browsers other than Chromium.

**Limits:** a notice needs the background worker and goes out within a few minutes. It cannot be recalled. Addresses that no longer work are not known until there is an email provider (D18). "Opened" includes "marked as read".

**Decisions needed:** **D01 before 1 January 2027.** D24: who approves notices, and may lapsed and pending members get them. D21: purposes and words for consent. D23: which resources, who allowed their use and who looks after them.

**Suggested next step:** P34.

## 26 December 2026: P32 leadership handover, support access and recovery

**Done, handover:** two of the President, the Membership Director and the Secretary agree that a role passes to a named person, with a day, a reason and where the approval is written down. Nobody takes part in their own. On the day, in one step, the old role, sessions, unused links and delegations end, the new role starts and the open cases move. See [decision 35](decisions/0035-leadership-handover.md) and the [runbook](runbooks/staff-access.md).

**Done, new person:** their own account, their own password by link, and two-step verification before the role works. The page shows if both exist. Nobody sees or passes on a password.

**Done, history:** a handover, its approval and the list of moved cases cannot be changed or deleted. Past actions keep the old name. A case about the new person stays behind and is listed.

**Done, support access:** the super admin reads a few facts of one member record for at most two hours, after one of the three offices agreed. Every view is recorded.

**Done, recovery:** an office that nobody can fill in the usual way. Built and tested, with its own switch, because the Board has not approved it.

**Changed:** giving someone a case and ending a role now wait for each other, so a case cannot slip to a person who is leaving. Removing a role also ends unused links, email changes and delegations.

**Added:** migration `0025` with three tables, applied to the local development and test databases; the setting `HANDOVER_MODE`; six permissions, one kind of private file, seven messages and two pages. No package or service. Staging and production refuse to start with the setting open until D15 is answered. No real person received any access.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 703 unit tests (17 new), 887 database tests (25 new), 159 browser tests (2 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of every page of ten roles and the new pages at four sizes: 736 scans, no violation. Screenshots are in `docs/evidence/p32`.
Five rules were broken on purpose, one at a time (links of the leaver, the end of support access, who the second person is, and both waits), and tests failed each time. The first test for the waits did not notice, so it was rewritten.

**A test that ran out of time:** one dashboard test needed more than its 30 seconds in one full run, and in the rehearsal below. It reads every page of every list right after the other tests filled the tables, when PostgreSQL still plans with old statistics. The renewals list then took 0.7 seconds a page, and 0.06 seconds with fresh statistics. The test now refreshes them first. Its limit and its checks are the same.

**Open, tests only:** the test of failed jobs waits up to 20 seconds for its message, behind all messages that the other tests left. It passed, but that wait now takes nearly as long, so it could run out as more tests are added.

**Upgrade from P31, rehearsed:** the migration left every existing row unchanged. The code before P32 then ran on the new database: 860 of its 862 tests passed. One counts the protected tables, and there is one more. The other is the dashboard test above, which passed when it ran alone.

**Not verified:** acceptance by the President, the Secretary or the Board, their interviews (C7), any server, CI on GitHub, a real phone, and browsers other than Chromium.

**Limits:** a planned handover needs the background worker, and happens a few minutes after midnight in Lagos. Mailboxes, bank mandates, Zoom and WhatsApp are changed by hand. If officers still hold office but cannot be reached, the portal offers no recovery. If all three offices and the super admin are gone, nobody can act in the portal.

**Decisions needed:** **D01 before 1 January 2027.** D15: whether the Membership Director takes part in handovers, whether the super admin is second person when only one office is free, support access, the recovery, and officers who cannot be reached. D14: minutes.

**Suggested next step:** P33.

## 26 December 2026: stand-ins for approving minutes (follow-up to P31)

**Why:** in P31 nobody could approve minutes while the President was away or had helped to write them. The product lead asked that the Membership Director or the Secretary take over.

**Done:** the Membership Director or a Secretary decides in the President's place, on a new page, "Minutes approvals". They say why the President does not decide. If the President had a part in the minutes, or nobody holds the office, the portal knows it, does not ask, and tells the stand-ins at once. The President is told of each decision made in their place, and the history keeps the reason. See [decision 34](decisions/0034-minutes-stand-ins.md).

**Unchanged:** nobody approves minutes they drafted or sent, whatever their office.

**Access:** a stand-in reads only the version that waits, with its attachments, and only until it is decided. The Membership Director still cannot open the register, earlier versions or decisions.

**Added:** one permission, one page, one message and one figure on staff home. No database change, package, setting or service.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 686 unit tests (3 new), 862 database tests (3 new), 157 browser tests (1 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of every page of ten roles and the new pages at four sizes: 660 scans, no violation. The screenshots in `docs/evidence/p31` were taken again. Two rules were broken on purpose, one at a time (the reason, and the end of reading), and tests failed each time.

**Not verified:** acceptance by the President, the Secretary, the Membership Director or the Board, any server, a real phone, and browsers other than Chromium.

**Limits:** the portal cannot know that the President is really away. If the Secretary wrote the minutes, the President cannot decide and nobody else holds either office, they still wait, and the page says so.

**Decisions needed:** D14 and D15: ratify the stand-ins, and that the Membership Director may read minutes that wait, with private attachments. **D01 before 1 January 2027.**

**Suggested next step:** P32.

## 26 December 2026: P31 Board minutes and the decision register

**Done, minutes:** the Secretary adds a meeting with its day, owner, PDF and attachments, and sends it for approval. Every save is a new version. The President approves or returns it with a reason, unless they helped to write it. Versions, approvals and names stay when the office changes hands.

**Done, who reads:** the Secretary and the President. Other Board members read the current approved version of the meetings that were opened to them, without private attachments. Members, other staff and the super admin read nothing, also with a direct or copied address. Closing a meeting to the Board works at once. See [decision 33](decisions/0033-minutes-and-decisions.md).

**Done, decisions:** recorded only from approved minutes, with owner, day, status and versions. A decision can be joined to an answered application, fee schedule, event, event change or certificate list. Staff of that record see its number, day, status and a note.

**Done, approvals:** a list of what was approved in the portal, with number, kind, office, result and day, and no name, evidence or reason.

**Done, record of use:** lists, searches, views, downloads, refusals, changes and exports are recorded. The President sees who opened the papers of a meeting. The only export is the decision register, for the Secretary, with a reason and a recent password and code.

**Added:** migration `0024` with three tables and five columns, applied to the local development and test databases; the setting `MINUTES_MODE`; eight permissions, two messages, three pages and one download address. No package or service. Staging and production refuse to start with the setting open, until D14 and D21 are answered. Nothing can be deleted.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 683 unit tests (8 new), 859 database tests (33 new), 156 browser tests (1 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of every page of ten roles and the new pages at four sizes: 648 scans, no violation. Screenshots are in `docs/evidence/p31`.
Three rules were broken on purpose, one at a time (closing, private attachments, drafts), and tests failed each time. With 600 meetings and 3,000 decisions every list took less than a tenth of a second.
After these runs one capital letter on the approval page was corrected; the build, and the unit, database and minutes browser tests that cover it, were run again.

**Upgrade from P30, rehearsed:** the migration left every existing row unchanged. P30's code then ran on the new database: 825 of its 826 tests passed. The other one counts the protected tables, and there are three more. P30's invented sample minutes had to be given a checked file first, because the database now asks for one. P30 has no page that writes minutes.

**Tests changed on purpose:** the payout test used "yesterday", which failed between midnight and 1 am in Lagos because a provider may count in UTC; it now uses two days back. Tests that depended on the order of the files no longer do. Database tests may take 20 seconds instead of 5, because one took 5.015 seconds on the busy computer. The Board page test allows the new menu link.

**Not verified:** acceptance by the Secretary, the President or the Board, their interviews (C7), any server, CI on GitHub, a real phone, the file in Excel, and browsers other than Chromium.

**Limits:** while the President is away, or helped to write the minutes, nobody can approve. A corrected version hides older decisions from the Board until the Secretary records their next version. A downloaded file cannot be called back.

**Decisions needed:** **D01 before 1 January 2027.** D14: who approves and who stands in, whether Board members read all approved minutes or only those opened to them, whether the super admin stays out, how long minutes are kept and who approves a removal. D21: privacy.

**Suggested next step:** P32.

## 25 December 2026: P30 Education reports

**Done, reports:** Education chooses a period and sees places held, attendance, who qualifies, certificates and the time to issue one, each with what it counts. Every event opens to its report rows, its groups and the people in each group.

**Done, definitions:** having a place is never taken for attendance. An event without a report, or with a row that has no answer, says "Not known yet" and stays out of the rates. People who came without a place are counted apart. See [decision 32](decisions/0032-education-reports.md).

**Done, needs attention:** a list of what keeps events from being finished, with the next step and a link. It has no period, so old work stays until it is done.

**Done, files:** event totals of a period, or the people of one event. Only the Education Director takes them, with a reason and a recent password and code. Neither holds an email address.

**Done, others:** members see their own past events. The Board sees sums, with no event, name, link or file. Two measures that had no value, the time to issue a certificate and attendance exceptions, now have one.

**Changed:** the code that works out who qualifies can now do many events at once. The reports, the working page, the lists, the measures and the Board all use it.

**Added:** two permissions, two staff pages and one download address. No database change, package, setting or service.

**The webinar:** one invented webinar went from draft to a corrected certificate, with a rule named "TEST RULE". Its totals were worked out by hand, counted with separate SQL and read from the reports, and all three agree. See [its record](evidence/p30/webinar.md). **It ran on the development computer, not on staging.** Staging does not exist.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 675 unit tests (8 new), 826 database tests (4 new), 155 browser tests (1 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed.
Three definitions were broken on purpose, one at a time, and the webinar test failed each time. An axe scan of every page of eight roles and the new pages at four sizes: 556 scans, no violation. A year of 300 events and 15,000 places took about a third of a second. Screenshots are in `docs/evidence/p30`.

**Going back to P29, rehearsed:** the database did not change, so P29's code was run on a test database that already held the P30 webinar. All of its 822 database tests passed. Undoing P30 means reverting one commit.

**Found and corrected while testing:** in the first full run 13 database tests failed, because the new webinar used the name of a sample person that another test expects only once. The new test now uses other names. The first acceptance run recorded nothing, because a README under `src` was edited while it ran. One unit test failed once while other checks used the computer, and passed alone.

**Tests changed on purpose:** the Board page has 29 values instead of 21, may show a percentage with both of its numbers, and no longer says "No data yet". Also the page and permission lists.

**Not verified:** the review by the Education Director, acceptance by anyone at ICF Nigeria, UAT-E2E-09 on staging, the real Zoom account and a real attendance report, any server, CI on GitHub, a real phone, the files in Excel, and browsers other than Chromium.

**Limits:** someone with a place at two events counts twice in a period. A period with one small event tells the Board nearly what happened to a few people, though without names.

**Decisions needed:** **D01 before 1 January 2027.** The Education Director: are the definitions right, and may the team take files too? D11: rule, approver and words. D13: the Zoom plan and one report with names replaced. D29: targets.

**Suggested next step:** P31.

## 25 December 2026: P29 certificates

**Done, designs:** a design holds the words of a certificate, who signs, a picture of the signature and whether minutes are printed. The approved logo is always on it. A second person approves each version, after reading a sample that is marked "Sample".

**Done, issuing:** Education chooses a design when it sends the list. Approving the list issues one certificate for each person on it, with a number that nobody can guess. A background job makes one private PDF each. A repeat, two workers or a stop halfway still leave one certificate, one PDF and one message. Failures stand in a list with "Try again".

**Done, delivery:** the email holds a link, never the PDF. Members sign in and see all their certificates. Someone without an account uses their private link, which opens only their own.

**Done, corrections and withdrawals:** Education asks with a reason, and someone else decides. A correction ends the old certificate and makes a new one with a new number; each names the other. The owner can open only the valid one. Education keeps every version.

**Done, credit:** certificates say nothing about it, unless the Education Director enters the type, the exact words, who authorised it and a proof. The approver sees these apart from the list. See [decision 31](decisions/0031-certificates.md).

**Changed from P28:** approving a list that names a design now issues certificates. The role matrix said that only the Education Director asks for a correction; the Education team can too.

**Added:** the package `pdfkit` 0.21.0; Inter font files with their licence in `assets/fonts`, unpacked from the website's own font with a tool that is not part of the project; migration `0023` with two tables and 15 columns, applied to the local development and test databases; the setting `CERTIFICATES_MODE`; two permissions, two file kinds, three messages, two staff pages and two download addresses. The job queue for documents is open. No new service. Staging and production refuse to start with the setting on.

**Not built on purpose:** a public page to check a certificate. It is the new question D33.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 667 unit tests (15 new), 822 database tests (43 new), 154 browser tests (2 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed.
The words of the PDF are compared with the person, the event and the number. The PDF was also looked at, with Yoruba and Igbo letters and with the longest words. An axe scan of every page of eight roles and the new pages at four sizes: 508 scans, no violation. Screenshots are in `docs/evidence/p29`.

**Upgrade from P28, rehearsed:** no existing record changed. Of P28's 779 database tests, 772 passed on the new tables, with its sample data adjusted to the new rules. Of the other seven, six issue, revoke or fill in a certificate in a way that the new rules refuse, or count the protected tables. One needs a setup step that the rehearsal leaves out.

**Found and corrected while testing:** the download for people without an account answered requests that came from other websites. It gave nothing away without the private link, but it broke our own rule, and acceptance case UAT-1A-26 failed on it. The failure stays in the acceptance register.
One dashboard test ran out of time in one of three full database runs. It passed in the other two and alone, but it is close to its limit of 30 seconds.

**Tests changed on purpose:** the test that documents are closed is gone, because the queue is open now; the count of protected tables (50 to 52); the certificate cases of the database now go through an approved design and an approved change; the text on the member's page while certificates are closed. Also the page, permission and file lists, and the closed settings of the staging check.

**Not verified:** acceptance by anyone at ICF Nigeria (EDU-07, EDU-08, EDU-09 and EDU-11 stay "Waiting"), real words or a real signature, a printed copy, the PDF with a screen reader, any server, CI on GitHub, a real phone, and browsers other than Chromium. The recovery and migration rehearsals of P25 were not repeated.

**Limits:** a PDF that someone downloaded cannot be called back. A name in another script, such as Chinese or Arabic, cannot be printed and must be corrected first. Someone whose membership ended cannot open earlier certificates.

**Decisions needed:** **D01 before 1 January 2027.** D11: the words, who approves, whether one approval is enough, minutes, credit, and whether former members may open earlier certificates. D22: who signs, with their written agreement. D33: a public check.

**Suggested next step:** P30, Education reports.

## 25 December 2026: P28 matching attendance and who qualifies

**Done, matching:** the portal matches a row of a report by itself only when the Zoom registration number or the email address is exactly the same. Everything else waits for Education, who say who it is, that the person never registered, that it is not a person, or that it is a repeat. Each answer needs a reason and stays in the history. The report never changes, and nobody becomes a member by attending.

**Done, counting:** overlapping joins count once, breaks do not count and nothing is rounded up. Each person shows the time, how late they came, the result and the reason. While a row is unclear, nobody is called absent.

**Done, rules and lists:** a rule has versions and needs a second person's approval. Education sends the whole list of an event, with any exceptions, and the Membership Director approves or returns it. The President may stand in with a reason. Nobody approves a list they had a hand in or are on. An approval issues nothing. See [decision 30](decisions/0030-who-qualifies.md).

**Changed from P27:** a report can be replaced until a list was sent, and again after that list is withdrawn or returned.

**Added:** migration `0022` with two tables and eight columns, applied to the local development and test databases; the setting `ELIGIBILITY_MODE`; two permissions, three messages and three staff pages. No new package or service. Staging and production refuse to start with the setting on.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 652 unit tests (29 new), 779 database tests (33 new), 152 browser tests (2 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed.
One invented webinar covers a repeated and overlapping join, a late join, another email address, no attendance, someone who never registered, a recorder, one second below the minimum and exactly on it, and an exception. An axe scan of every page of eight roles and the new pages at four sizes: 456 scans, no violation. Screenshots are in `docs/evidence/p28`.

**Upgrade from P27, rehearsed:** no existing record changed. Of P27's 746 database tests, 735 passed on the new tables, with its sample data adjusted to the new rules. Of the other 11, nine make a match, a judgement or a list in a way that the new rules refuse, or count the protected tables. One needs a setup step that the rehearsal leaves out. One ran out of time and passed when its file was run alone.

**Found and corrected while testing:** two people deciding about one rule at the same moment could both have been accepted, and so could two answers about one row. An approver who registered as a guest was not recognised as being on the list.

**Tests changed on purpose:** the count of protected tables (49 to 50); a corrected match now goes through a recorded answer; lists name their report and rule; the test that a judged report is locked now sends a real list. Also the page and permission lists, and the closed settings of the staging check.

**Not verified:** a real Zoom report, acceptance by anyone at ICF Nigeria (EDU-06 and EDU-07 stay "Waiting"), any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. The recovery and migration rehearsals of P25 were not repeated.

**Limits:** an approved list cannot be corrected before P29. The portal cannot know whether someone who was connected also paid attention.

**Decisions needed:** **D01 before 1 January 2027.** D11: how many minutes, whether time outside the planned hours counts, who approves rules and lists and who stands in, and whether someone who attended without registering may qualify. D13 and D21 as before.

**Suggested next step:** P29, certificates. It waits for D11 and D22: the template, the wording and who may correct or withdraw one.

## 25 December 2026: P27 Zoom and attendance files

**Done, attendance:** Education adds the attendance report of an event that has begun, as a CSV file. They say which row holds the headings, what each column holds, how dates are written and the time zone. A trial run shows good rows, rows with a problem and the reason, and warns when the times do not fit the event.
Nothing is saved before that. The same file is taken once. A corrected file replaces the earlier one with a reason, and both stay with their originals. Only the Education Director and the Education team can add or read reports. It works with Zoom switched off.

**Done, Zoom, practice version only:** an event can have a session that the portal makes, or the number of one made by hand. Registrations, cancellations and new times follow into the practice Zoom. A repeat or a lost answer does not register anyone twice. Failures stand in a list with a reason and "Try again", and never take away a place.
No real call to Zoom exists, and there is no place for its keys or passcodes. The [table of what Zoom can do](zoom.md) says what was read, what is uncertain and what ICF Nigeria must show. See [decision 29](decisions/0029-zoom-and-attendance.md).

**Added:** migration `0021` with two tables and 13 columns, applied to the local development and test databases; the settings `ATTENDANCE_MODE` and `ZOOM_MODE`; two permissions, one file kind, one job queue and two staff pages. No new package or service. Staging and production refuse to start with either setting on.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 623 unit tests (16 new), 746 database tests (33 new), 150 browser tests (3 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed.
An axe scan of every page of eight roles and the event and attendance pages at four sizes: 408 scans, no violation. Screenshots are in `docs/evidence/p27`.

**Upgrade from P26, rehearsed:** no existing record changed. Of P26's 713 database tests, 711 passed on the new tables. One needs a setup step that the rehearsal leaves out. One expects the older wording when a file is added twice, which is still refused.

**Found and corrected while testing:** the original report could not be opened from the page, because its link was not a signed one.

**Tests changed on purpose:** the case for an attendance file added twice now first adds a report that may be replaced, because a new rule answers earlier; five cases for the new rules stand beside it. Also the page, permission and file lists, and the closed settings of the staging check.

**Not verified:** anything with the real Zoom, a real Zoom report, acceptance by anyone at ICF Nigeria (EDU-04 and EDU-05 stay "Waiting"), any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. The recovery and migration rehearsals of P25 were not repeated.

**Limits:** the practice Zoom proves our rules, not how Zoom behaves. The person who adds a file must know its time zone. Nobody is matched to a member, no minutes are added up and nobody qualifies yet.

**Decisions needed:** **D01 before 1 January 2027.** D13: the Zoom plan, account owner, meetings or webinars, one sample report without real names, and who sends the joining email. D21: how long attendance files are kept. D11 before P28 can decide who qualifies.

**Suggested next step:** P28, matching attendance. Its rule for who qualifies waits for D11.

## 25 December 2026: P26 event calendar and publishing

**Done:** Education prepares an event with times, host, places, audience, picture and joining details. The Membership Director approves, returns or cancels it, and approves every later change. Another director or the super admin may stand in with a reason, and the Membership Director is told.
Nobody decides about an event they helped to prepare. Members register and cancel. Where an event allows it, people without a membership register by name and email, confirm through an emailed link, and get no Chapter record. Times show in Lagos time and in the reader's own.
A new time, new joining details or a cancellation goes to everyone with a place. See [decision 28](decisions/0028-events.md). Added migration `0020` with four tables, the setting `EVENTS_MODE`, five permissions, ten messages and one file kind. No new package or service.

**Closed until ICF Nigeria answers:** staging and production refuse `EVENTS_MODE=open`. The Board's decision was reported by the product lead and has not been received in writing.

**No learning credit:** no page has a field for it, and an event that mentions CCE or credit cannot be sent for approval. The list of attendance rules is empty until D11.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 607 unit tests (59 new), 713 database tests (44 new), 147 browser tests (5 new) and build. The dependency audit found 0 vulnerabilities. The Release 1A acceptance suite again: 23 cases passed, 4 blocked, none failed. An axe scan of every page of eight roles and the event pages at four sizes: 368 scans, no violation. Screenshots are in `docs/evidence/p26`.

**Upgrade from P25, rehearsed:** no existing record changed. Of P25's 669 database tests, 667 passed on the new tables. One expects the older table count, and one needs a setup step that the rehearsal leaves out. For four of the test files, the sample event of P25 first needed a number of places, which the database now asks for.

**Found and corrected while testing:** when an event was full, the answer to a guest differed for an address that already had a place, so a stranger could have learnt who comes.

**Tests changed on purpose:** the count of protected tables (48 to 49), the page and permission lists, the closed settings of the staging check, and the home page test, which now expects Events to lead to the portal's own calendar while events are open.

**Not verified:** acceptance by anyone at ICF Nigeria (EDU-01 to EDU-03 stay "Waiting"), real email, Zoom, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. The recovery and migration rehearsals of P25 were not repeated.

**Limits:** the word check finds common phrases about credit, not every one. Someone with a place can pass the joining link on. Details of people without a membership are kept until a period is agreed.

**Decisions needed:** **D01 before 1 January 2027.** D12: the decision in writing, a waiting list, priority for members, and how long to keep details of people without a membership. The President and Secretary: the stand-in power of the super admin. An approved privacy notice (D21).

**Suggested next step:** P27, Zoom and attendance. It waits for D13.

## 25 December 2026: P25 Release 1A readiness decision

**Answer: no-go.** The portal stays on the development computer with invented data. Of 18 items, none is met, 7 are partly met, 6 are not met and 5 are not started. The [checklist](release-1a-readiness.md) says who can clear each one. Nobody at ICF Nigeria has signed anything.

**Done, the checklist:** `npm run readiness` writes it from the decisions, the acceptance results and the rehearsal. It cannot say "Go" while one of them is open or one of four signatures is missing, and "Go" would still permit nothing by itself. See [decision 27](decisions/0027-release-readiness.md).

**Done, the parts of P34 to P38 that one computer can show:** a [security review](security-review-1a.md), [usability checks](evidence/p25/usability.md), a [recovery and load rehearsal](evidence/p25/recovery.md) (`npm run rehearse:recovery`) and the [migration rehearsal](evidence/p25/migration.md) again. No new package, setting, service or migration.

**Done, on paper:** a [draft runbook for operations](runbooks/operations.md), with every contact "Not confirmed" and therefore not published, and a decision paper for the Board in `docs/release-pack/` (not in Git).

**Found and corrected:** five faults, in the register as DEF-25-01 to DEF-25-05. The serious one: when a database query failed, the server log held its values, which can be an email address or a name. Only invented people were involved.
The others: no limit on refused payment notices, a server error for an address with a zero character, a Sign in button that looked ready while the next page loaded, and two main regions on a page that was not found.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 548 unit tests (25 new), 669 database tests (1 new), 142 browser tests (23 new) and build. The dependency audit found 0 vulnerabilities. The acceptance suite: 23 cases passed (3 new), 4 are blocked, none failed.
An axe scan of every page of six roles at four sizes: 284 scans, no violation. The recovery rehearsal passed 16 checks, with the P24 build as the previous one, and the migration rehearsal 12.

**Not verified:** acceptance by anyone, an independent review, any server, HTTPS, encrypted storage and backups, scheduled backups, alerts that reach a person, a real payment provider, email, storage or scanner, real or anonymised files, CI on GitHub, screen readers, a real phone, and browsers other than Chromium.

**Limits:** the limit on notices counts in one running program and for each address, so the host should add its own. Our size and time limits for pages are not agreed (D20). The `pg` package warns that its next major version will refuse two queries at once on one connection, which the portal sometimes does: look at this before that upgrade.

**Decisions needed:** **D01 before 1 January 2027.** Then D16, D17 to D21, D09, D15, and the policies D02, D03 and D07. All of them are in the checklist.

**Suggested next step:** the Board decides on the paper. P26, the event calendar, does not depend on the release, but its own rules wait for D12.

## 25 December 2026: P24 acceptance rehearsal and the January register

**Done, the January register:** its three sheets can now go in, all together and once, after the Finance Director and the Membership Director both approve. Neither may have added a sheet, asked, or have a renewal of
their own in it. Each member sees their own January renewal, payments and old receipt number. Nobody in it gets a second invoice, a reminder or an unpaid line for that year, and its bank lines cannot be matched again. Money
without an owner counts for nobody. Unpaid and part-paid people are listed, and nothing bills them by itself. See [decision 26](decisions/0026-january-register.md) and the [runbook](runbooks/interim-renewals.md). Added
migration `0019` with four tables, two permissions, two messages and the page `/staff/register`. No new package, setting or service.

**Done, the acceptance suite:** `npm run uat` runs 24 cases and writes the [UAT register](uat-register.md). A case passes only when every test named for it ran and passed, and a unit test holds the register to that. New
tests: a sample month worked out by hand, a member without a Global ID who links one later, and the January register in the browser.

**This is a rehearsal by the developer with invented data. No ICF owner has accepted anything, and the pilot is not approved.** A form for the owners, with room for their results and signatures, is in `docs/uat-pack/` (not in Git).

**Result of the suite:** 20 cases passed, 4 are blocked, none failed and none was left out. The first two full runs had failures. They stay in the register with their fixes.

**Verified on this computer (developer checks only, invented data):** format, lint, type check, 523 unit tests (19 new), 668 database tests (18 new), 119 browser tests (one replaced by a longer one) and build. The dependency audit found 0 vulnerabilities. The checks ran on the source that the register describes.

**Rollback drill:** the [rehearsal](evidence/p24/rehearsal.md) now also adds the January register, and still restores the earlier state exactly.

An axe scan of 9 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p24`.

**Upgrade from P23, rehearsed:** no existing record changed, there or in the local development database. Of P23's 650 database tests, 647 passed on the new tables. One expects the older table count, one the older message about the January register, and one needs a setup step that the rehearsal leaves out.

**Found and corrected while testing:** a register without any unmatched money could never be approved. Three faults were in the tests themselves: files that shared membership years, a page test that
mistook the new page for a home page, and a check of every record as every role that ran past its 5 seconds and now has 30. All four are in the register as defects. Outside the suite, a member's
card said "Recorded in January" above a payment from December, and now says which year the dues are for.

**Tests changed on purpose:** the count of protected tables (44 to 48), the page and permission lists, and the test that said the January register cannot be approved, which now follows it to the end.

**Blocked, with the reason in the register:** the real payment provider in test mode (D09), a real email (D18), a restore on staging (D17, D20) and the real January register (D01, P38).

**Not verified:** acceptance by anyone at ICF Nigeria, a qualified IT review, real data, staging, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium.

**Limits:** an added register cannot be corrected in the portal. A company transfer that paid for several people under one bank reference is held. A payment without a bank reference is not recognised on a later statement.

**Decisions needed:** **D01 before 1 January 2027.** D16: who accepts each part. D32, new: who approves if a director is in the register. D02, D03 and D07 for unpaid and part-paid January renewals. D09, D17, D18 and D20 to unblock the four cases.

**Suggested next step:** the owners perform the acceptance tests on a staging copy. P25, the Release 1A readiness decision, needs their results.

## 25 December 2026: P23 records from before the portal

**Done:** Finance can add earlier payments and opening balances, and compare the January register. Membership can add old forms, which only fill empty details of known members. Every file is
checked before anything changes: rows, results with reasons, fingerprints, and totals by year and currency compared with what the source itself says. A difference must be explained before a Finance
Director who did not add the file can approve it. Membership says who a person is without seeing amounts. Earlier money stays apart from the real ledger: it pays no invoice, activates nobody and
makes no receipt. See [decision 25](decisions/0025-earlier-records.md), the [sources and fields](migration.md) and the [cutover runbook](runbooks/cutover.md). Added migration `0018` with six tables, the setting
`HISTORY_MODE`, two permissions, and the command `npm run rehearse:migration`. No new package.

**For ICF Nigeria, not in Git:** a guide to preparing safe sample files, and a checklist for the owners to sign, in `docs/migration-pack/`.

**No real sample was received and there is no staging server.** So the dry run used invented files on this computer. Production refuses to start with `HISTORY_MODE` open.

**Verified on this computer (parts of UAT-MIG-01 to UAT-MIG-03 and UAT-MEM-18, developer checks only, invented data):** format, lint, type check, 504 unit tests (24 new), 650 database tests (19 new), 119 browser tests (2 new) and build. The dependency audit found 0 vulnerabilities. Covered:

- Files with missing amounts and dates, repeated references, equal payments on one day, mixed currencies, damaged rows and people nobody knows. Every total was worked out by hand.
- The same file twice, the same rows in another order, and a later file that adds only what is new.
- Every role against every step, a person's own file, a person's own record, two approvals at once, and a failure half-way that saves nothing.
- The database refusing the same things when the portal is bypassed, and refusing to commit the January register.
- An imported member being asked for what is missing, with nothing filled in for them.

**Rollback drill:** the rehearsal backs up, imports, restores and imports again on throwaway databases. The restored data was identical, and the second import gave the same fingerprints. The
[report](evidence/p23/rehearsal.md) has the figures. PostgreSQL writes two rules with fewer brackets after a restore, so the comparison ignores brackets and spaces in rules.

An axe scan of 9 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p23`.

**Upgrade from P22, rehearsed:** no existing record changed, there or in the local development database. Of P22's 631 database tests, 629 passed on the new tables. One expects the older table count, and one needs a setup step that the rehearsal leaves out.
Before the upgrade, one P22 test (other people's records, every role) ran past its 5 seconds on a busy computer. It passed in the other runs, but is close to its limit.

**Found and corrected while testing:** the member accounts page worked out one balance at a time and took a third of a second per page in the test database. It now takes a sixth of that. The Status filter on the new
Finance page offered Membership's file types.

**Tests changed on purpose:** the count of protected tables (38 to 44), the page, permission and file lists. In the dashboard tests, one check now finds its member by record number instead of reading every
page, and one that runs every figure for every role may take 30 seconds. Both ran out of time as the shared test database grew. What they check is the same.

**Not verified:** real or anonymised files, their headings, staging, the time a real move takes, real backups, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium.
No acceptance test has been run.

**Limits:** an earlier record cannot be corrected or removed in the portal once it is added. Two real, equal payments by one person on one day stay out. Years are calendar years. Only the Finance Director sees earlier
records; members do not yet. Invitations are sent one at a time. The January register is added for good in P24.

**Decisions needed:** **D01 before 1 January 2027.** D04, D05, D06, D09 and D21, with samples. From Finance: how far back payments go, who confirms opening balances and for which day, and when the
financial year starts.

**Suggested next step:** P24, Release 1A acceptance testing and the January register.

## 25 December 2026: P22 dashboards, exports and measures

**Done:** Membership, Finance, staff home and the Board overview open with figures, work to do first. Each staff figure opens the exact list behind it, and shows its meaning, period,
source, owner and the time it was read. The Board sees totals only, with no name, link or download. New downloads: invoices of one status (Finance Director) and the member list of one status
(Membership Director). The payment download now follows its status. A new page lists the measures of proposal section 11. Every signed-in page outside production says "Invented data".
See [decision 24](decisions/0024-dashboards.md). New module `reporting`, new permissions `member_list:export` and `measure:view`. No migration, setting or package.

**Verified on this computer (parts of UAT-MEM-16, UAT-MEM-17, UAT-FIN-12, UAT-FIN-14, UAT-GOV-01 and UAT-SEC-05, developer checks only, invented data):** format, lint, type check, 480 unit tests
(3 new), 631 database tests (20 new), 117 browser tests (3 new) and build. The dependency audit found 0 vulnerabilities. Covered:

- An invented ledger worked out by hand: full, part, refunded and mismatched payments, two currencies, and days that begin in Lagos.
- Every staff figure against all pages of its list, and every invoice, member and payment download against its list for each status.
- Every role against every figure and both new downloads, and a Board member asking for the files directly.
- A missing reason, an old password check, an unknown status, and text that a spreadsheet would run.
- Phone-sized tasks: from a figure to its invoices and their file, and from a figure to a member with an incomplete profile.

An axe scan of 13 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p22`. With 10,000 invented members, all the figures of a page were read in 1 second or less.

**Found and corrected while testing:** the figure for fees to approve was readable with a wider permission than its own, so each figure now asks for its own. A removed photo still
counted as a photo. The filters of member accounts took 6 seconds with 10,000 members and now take a fraction of one.

**Also corrected:** the rows for D30 and D31 in the Gate 0 list had their columns in the wrong places.

**Tests changed on purpose:** the page and permission lists, the Board page, and two browser checks that used the old links with counts.

**Not verified:** a figure that fails inside the running portal (only the card that reports it was tested), real data, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. Going back to P21 was not
rehearsed; there is no database change to undo. No acceptance test has been run.

**Limits:** the open membership reviews and the approval lists show at most 100 records each, though the count of reviews has no such limit. The share of payments with a known member counts payments of every kind, not amounts. Events and certificates
have no figures until they are built.

**Decisions needed:** **D01 before 1 January 2027.** D03 and D05: what unpaid, lapsed, mismatch and complete profile mean. D29: starting values and targets for the measures. D15: who may see
totals and download lists.

**Suggested next step:** P23, preparing the existing member data.

## 25 December 2026: P21 receipts and reconciliation

**Done:** Every confirmed payment on an invoice has a private receipt that its beneficiary and the Finance Director can open and print. Finance adds the payment
provider's payout reports, chooses the columns of a bank's file, and agrees a payout with the bank's own line. "Payment confirmed" and "Reached the bank" are shown
separately everywhere. What does not agree is listed as a difference, which Finance explains and the President accepts. No amount is ever changed to fit. A payment list
for any period up to a year can be downloaded, as can a report that puts member and purpose beside each bank line. See
[decision 23](decisions/0023-receipts-and-reconciliation.md) and the [runbook](runbooks/reconciliation.md). Added migration `0017`, the setting `RECONCILIATION_MODE` and
four permissions; applicants can now open their own receipts. No new package.

**Who accepts a difference is a draft until D30,** so staging and production refuse to start with it switched on. No bank or provider was contacted, and no real file was used.

**Verified on this computer (parts of UAT-FIN-10 to UAT-FIN-13 and UAT-SEC-05, developer checks only, invented data):** format, lint, type check, 477 unit tests
(20 new), 611 database tests (29 new), 114 browser tests (1 new) and build. The dependency audit found 0 vulnerabilities. Covered:

- An invented batch that reconciles to the bank's net to the kobo, with its fees shown and nothing unexplained; and one with every kind of line that does not agree.
- Receipt, list, export and ledger showing the same amounts, for full, part and corrected payments.
- Another member's receipt, a suspended or closed member, and every role against every new page, function and export.
- The same report, payout or line twice, totals that do not add up, impossible days, and two people pressing at once.
- Text that a spreadsheet would run, amounts with a minus sign, a missing reason, an old password check and more than a year.
- The database refusing the same things when the portal is bypassed, and the setting switched off.

An axe scan of 15 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p21`.

**Upgrade from P20, rehearsed:** no existing record changed. Of P20's 582 database tests, 580 passed on the new tables. One expects the older table count, and one needs a
setup step that the rehearsal leaves out.

**Mistake, corrected:** an early draft of migration `0017` was applied to the local development database by accident, before the receipt had a currency. The final version differs by one empty
column, its check and one function. These were added by hand in one transaction and the migration record was set to the final file. The structure is now identical to
a clean build, and every existing record equals the snapshot taken after P20. No other database had the draft, except the test database, which is rebuilt on each run.

**Tests changed on purpose:** the count of protected tables; the page and permission lists; and one browser check, because a receipt number is now a link.

**Not verified:** a real bank statement or payout report, any real provider, printing on paper, a delivered email, any server, CI on GitHub, screen readers, a real
phone, and browsers other than Chromium. Going back to P20 was not rehearsed. No acceptance test has been run.

**Limits:** one payout for each file, in one set layout, and only with a net above zero. An agreement between a payout and a bank line cannot be undone. Months are not closed, so a later refund changes
an earlier month's report. Receipts say only "ICF Nigeria". Receipts from before P21 do not show what was left to pay.

**Decisions needed:** **D01 before 1 January 2027.** D09: a bank statement and a payout report with personal details removed. D25: accept this report in place of
bank narration. D30: who accepts a difference. D31: what a receipt must say. D08: stand-ins. D15: the role list.

**Suggested next step:** P22, dashboards and reports.

## 25 December 2026: P20 bank transfers and joint approval

**Done:** Finance adds a bank statement as a CSV file, and every line of incoming money starts as unallocated. A proposed new role, Finance support, adds evidence
with its own number and proposes whose money a transfer is: payer, invoices, exact shares, evidence and reason. The Finance Director and the President each
approve the same version, and the second approval records the payment, every share and the receipt numbers together. One company can pay for several members.
A proposal that is sent back needs a new version and both approvals again. The Finance Director can give a transfer to somebody or mark it as a payout of the
payment provider. The portal never matches anything by itself. See [decision 22](decisions/0022-bank-transfers.md) and the
[runbook](runbooks/bank-transfers.md). Added migration `0016`, the setting `TRANSFERS_MODE`, five permissions and one role. No new package.

**Every rule here is a draft until D08 and D27,** so staging and production refuse to start with it switched on. No bank was contacted and no real statement was used.

**Verified on this computer (parts of UAT-FIN-08, UAT-FIN-04 and UAT-FIN-06, developer checks only, invented data):** format, lint, type check, 457 unit
tests (29 new), 582 database tests (67 new), 113 browser tests (2 new) and build. The dependency audit found 0 vulnerabilities. Covered:

- A company paying for one and for three members, an unclear reference, and a transfer that nobody can identify, which stays unallocated.
- Shares too low, too high, repeated, empty, above the balance, in another currency, for an unknown or cancelled invoice, or for a part that nobody approved.
- The same statement twice, overlapping ones, three at once, a covered day that reads differently, and lines that look the same.
- One person with both roles, the proposer, a beneficiary, a role taken away, an old password check, and evidence replaced or removed after the first approval.
- Both approvers at once, one approver twice at once, two transfers for one invoice, and an online payment before, during and after approval: recorded once at most.
- Every role against every new function, page and file; the database refusing the same things when the portal is bypassed; and the setting switched off.

An axe scan of 14 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p20`.

**Upgrade from P19, rehearsed:** no existing record changed. Of P19's 515 database tests, 510 passed on the new tables. Four expect the older roles and table
count. One needs a setup step that the rehearsal leaves out. For 214 of them the sample match first had to be given evidence, which is now compulsory. The local
development database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** counts of roles and protected tables; who may add and open financial files; the Finance Director now lands on staff home, because
that office has two work areas; and the check that a deployed portal refuses test accounts closes the new setting first. The check that no code can send money
reads its files side by side, because it ran out of time in one full run. In one browser run the check of deployed settings also ran out of time, while the
database upgrade ran beside it. The unit check of
module boundaries did the same once beside lint and type check. Both passed alone, and both full runs were then repeated by themselves and passed.

**Not verified:** a real statement from ICF Nigeria's bank, any real provider, a delivered email, any server, CI on GitHub, screen readers, a real phone, and
browsers other than Chromium. Going back to P19 was not rehearsed. No acceptance test has been run.

**Limits:** three different people are needed, and there is no stand-in, so a transfer for the Finance Director's or President's own dues cannot be approved. One
statement layout, in naira only, and gaps between statements are not reported. A wrong match can only be reversed as a whole or refunded from its credit. The database
itself still accepts a bank payment without a proposal when its line never had one; no code in the portal can make one. No receipt document and no reconciliation (P21).

**Decisions needed:** **D01 before 1 January 2027.** D08: ratify both approvers and name stand-ins. D27: who proposes, and whether Finance support is right. D09: a
sample statement with personal details removed. D15: the role list. D07: extra money and parts.

**Suggested next step:** P21, receipts and reconciliation. Its bank and settlement part waits for the samples in D09.

## 25 December 2026: P19 part payments, extra money and corrections

**Done:** Exact balances for part payments, with instalments only after the President approves them for one invoice. One list of money and notices that
do not fit, with expected and received side by side, and no way to force a match. Extra money shows as credit. Refunds, chargebacks and reversals are
separate entries linked to the original, asked for by Finance and approved by the President. A refund is made outside the portal and counts only once
Finance records its reference and evidence. When dues go back after they made or renewed a membership, nothing changes by itself: a review opens for the
Membership Director and automatic lapsing waits. Finance can go from member to invoice to payment to correction, and members see their own history. See
[decision 21](decisions/0021-part-payments-and-corrections.md) and the [runbook](runbooks/corrections.md). Added migration `0015`, the setting
`CORRECTIONS_MODE` and six permissions. No new package.

**Every rule here is a draft until D07,** so staging and production refuse to start with it switched on. The portal has no code that can send money, and a
test checks that. No provider was contacted and no money moved.

**Verified on this computer (parts of UAT-FIN-04, UAT-FIN-06, UAT-FIN-07, UAT-FIN-09, UAT-MEM-04 and UAT-MEM-11, developer checks only, invented data):**
format, lint, type check, 428 unit tests (19 new), 515 database tests (40 new), 111 browser tests (2 new) and build. The dependency audit found 0
vulnerabilities. Covered:

- Part, full and extra payments; parts in order, parts that do not add up, a balance that changed before approval, and instalments that were ended.
- Full and partial refunds, chargebacks and reversals; refused, withdrawn and stopped ones; five people pressing at the same moment; the same outside
  reference twice; more than was paid; missing evidence; impossible days.
- Six generated stories of eight steps each: received equals applied, credit and returned to the kobo after every step.
- Another amount, an unknown reference and early or late refund notices. None of them records a payment.
- No activation or renewal on a part payment, no loss of access after a refund, and lapsing that works again once the review closes.
- Every role against every new function and page, own requests, own records, other members' records, suspended members, and the setting switched off.

An axe scan of 16 screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p19`.

**Upgrade from P18, rehearsed:** no existing record changed. Of P18's 475 database tests, 464 passed on the new tables. Ten expect rules or table counts
that changed on purpose: a correction needs evidence, and a part needs approved instalments. One needs a setup step that the rehearsal leaves out. For 214 of
them the sample refund first had to be given evidence. The local development database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** three checks of online payments used an amount below the balance, which now needs instalments, so they use the whole balance.
The sample refund and the refund checks now carry evidence, a reference and a day. The check that a deployed portal refuses test accounts closes the new setting first.
The browser check of a changed file link failed in one full run. It replaced the first letter of the link's key with a dash, and that key already began with
one, so the owner's own link was unchanged and opened. The check now always changes the link. The full run was then repeated and passed.

**Defect from P17 and P18 found and fixed:** a confirmed online payment on an invoice stopped that member from lapsing for ever, even after the money went
back. Only a payment that is really on its way does so now.

**Not verified:** any real provider, bank or refund, a delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other than
Chromium. Going back to P18 was not rehearsed. No acceptance test has been run.

**Limits:** a year already recorded as renewed never lapses by itself afterwards, even if all its dues went back; a person must act. Credit cannot move to
another invoice. A transfer for several invoices can only be reversed as a whole until P20. A refund or chargeback that was recorded by mistake has no screen
to undo it. No bank transfers (P20) and no receipt document (P21).

**Decisions needed:** **D01 before 1 January 2027.** D07: who may pay in parts, what happens to extra money, who approves refunds and how many people, and what
happens to a membership when dues go back. D09 for the payment account.

**Suggested next step:** P20, bank transfers and joint approval of unclear ones. Its rules wait for D08 and D27.

## 25 December 2026: P18 payment notices and posting

**Done:** The portal accepts signed payment notices, asks the provider about each one, and posts a confirmed payment once: payment, share of the
invoice, receipt number, audit entry, message and a look at the membership, together or not at all. The notice, the member's page, the worker and
Finance's "Check again" use the same step, in any order. Finance has a page of payment notices. Money that does not agree, or that the invoice does
not need, is held. Members see their receipt number and balance. See [decision 20](decisions/0020-payment-notices-and-posting.md) and the
[runbook](runbooks/payment-notices.md). Added migration `0014`, the setting `PAYMENTS_WEBHOOK_SECRET`, two job queues and one permission. No new package.

**The provider is still a practice one.** It signs its notices as Paystack documents today. Paystack itself is not connected (D09), was not contacted, and no
money moved.

**Verified on this computer (UAT-FIN-05 and UAT-FIN-06, parts of UAT-MEM-04, developer checks only, invented data):** format, lint, type check, 409 unit tests
(24 new), 475 database tests (29 new), 109 browser tests (1 new) and build. The dependency audit found 0 vulnerabilities. Covered:

- Ten copies of one notice at the same moment give one payment, one receipt number, one message and one activation.
- Forged, changed, old, future, too long and unsigned notices, the older signature, and another secret are refused, and nothing of them is kept.
- Notice first, page first, all at once, repeated, and a success after a failure give the same result.
- An interruption while saving the notice, between the answer and the payment, and in the last step of posting; a silent provider; and every notice lost.
- Another amount or currency, a failed, open or unknown payment, an invoice paid twice, settled by transfer or cancelled: nobody is activated.
- Balance, payment and receipt agree to the kobo. Every role is tested on the new page and actions.

An axe scan of nine screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p18`.

**Upgrade from P17, rehearsed:** no existing record changed. Seven payments that P17 had confirmed but could not post were then posted once each. Of P17's
446 database tests, 445 passed on the new tables. One needs a setup step that the rehearsal leaves out. For 214 of them, one sample notice had
to be changed first, because the database now refuses a notice that begins as posted. The local development database was then upgraded with every
existing record unchanged.

**Tests changed on purpose:** P17's tests expected that a confirmed payment changes nothing. They now expect it to be posted. A late payment is on
Finance's list to check only if it is held. Sample data takes a notice in before it calls it posted.

**Not verified:** any real provider, its signature on a real notice, real or test money, a delivered email, any server, CI on GitHub, screen readers, a
real phone, and browsers other than Chromium. Going back to P17 was not rehearsed. No acceptance test has been run. The Paystack rules come from
search summaries of its own pages, which refuse automated reading. Check them on a real test account.

**Limits:** no refund, reversal, part payment or way out for held money (P19, D07). No bank transfers (P20) and no receipt document (P21). A new applicant still
cannot become active outside the tests, because the Chapter ID format is missing (D06). Nothing yet limits how often someone calls the notice
address (P34); a call without a valid signature costs little and stores nothing.

**Decisions needed:** **D01 before 1 January 2027.** D07 before P19. D09 for the payment account, test access and channels.

**Suggested next step:** P19, part payments, overpayments, refunds and reversals. Its rules wait for D07.

## 25 December 2026: P17 starting an online payment

**Done:** A member, or an approved applicant with an invoice, can start an online payment for the whole balance and say who pays: themselves, another
person or a company. The server fixes the invoice, purpose, people, amount, currency and reference. Paying happens on the provider's own page. After
returning, the page shows "Verifying payment" until the server has asked the provider. The worker asks too. Double clicks, silence, failure, expiry
and late answers are handled, and another amount or currency is held. Finance has a read-only list. See
[decision 19](decisions/0019-online-payment-attempts.md). Added migration `0013`. No new package and no new setting.

**The provider is a practice one, for development and tests only. The Paystack adapter was not built,** because nobody has confirmed test access and
channels (D09). A confirmed attempt changes no balance and no membership: P18 posts payments. No provider was contacted and no money moved.

**Verified on this computer (parts of UAT-FIN-04, UAT-FIN-05 and UAT-SEC-06, developer checks only, invented data):** format, lint, type check, 385 unit
tests (14 new), 446 database tests (32 new), 108 browser tests (2 new) and build. The dependency audit
found 0 vulnerabilities.
Covered: another payer than the beneficiary; amount, currency, reference and purpose sent by a browser are ignored; wrong requests refused before they
leave; eight presses and eight checks at once; pending, failed, expired and unanswered attempts; a payment just before and long after the end; another
amount, currency or reference; a made-up return address; another member's invoice; every role; payments switched off, set to test and set to live; and
attempts to go around the code in the database. An axe scan of ten screens at 390, 768 and 1440 pixels found no violations. Screenshots are in
`docs/evidence/p17`.

**Upgrade from P16, rehearsed:** no existing record changed. Of P16's 414 database tests, 409 passed on the new tables. Four insert an attempt that is
already confirmed, which the database now refuses on purpose, and one needs a setup step that the rehearsal leaves out. The local development
database was then upgraded with every existing record unchanged.

**Defects from P16 found and fixed:**

- Finance's list of members to invoice for renewal showed only the first 25 people, because the total counted one page. Now tested.
- An open payment for one invoice would have stopped every member from lapsing. No payment could exist before now, so nothing was affected.

**Tests changed on purpose:** the role matrix, page list and mock gateway tests include P17. Tests and sample data now confirm an attempt in two
steps, because the database refuses one that begins confirmed. The renewal journey now ends at "Pay online".

**Not verified:** any real provider, real or test money, a delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other
than Chromium. Going back to P16 was not rehearsed. No acceptance test has been run. The full browser suite needs `--workers=3` on this computer: with
eight at once, three older tests ran out of time, and passed on their own.

**Limits:** no part payment (D07). A held attempt has no way out until P19 and P20. The portal cannot close a checkout at the provider, so someone who
keeps an old page open could pay twice; Finance would see it. Draft times: 30 minutes for a checkout, then three days of checking.

**Decisions needed:** **D01 before 1 January 2027.** D09 for the payment account, test access and channels. D07 for part payments.

**Suggested next step:** P18, posting confirmed payments. The Paystack adapter can follow as soon as D09 is answered.

## 25 December 2026: P16 renewals, reminders and lapsing

**Done:** The Membership Director prepares the renewal dates of a year and the President approves them. A member reviews their details, confirms
their dues, which issues one invoice, and sees what to pay. Finance can issue for people they tick. Unclear ICF Global evidence puts a member on
hold. Settled dues add one new period and bring a lapsed member back under the same Chapter ID. Wholly unpaid members lapse after the approved last
day. The Finance Director asks for an exemption and the President decides. Reminders go out on approved days and stop once dues are settled. The
Membership Director downloads the unpaid list. See [decision 18](decisions/0018-renewals.md). Added migration `0012` and the setting
`RENEWALS_MODE`, closed by default and refused when open in staging and production. The January runbook now covers cutover. No new package. No real
fee or date was entered.

**Verified on this computer (parts of UAT-MEM-10, 11, 12 and 17, developer checks only, invented data):** format, lint, type check, 371 unit
tests (15 new), 414 database tests (31 new), 106 browser tests (2 new), build and dependency audit (0 vulnerabilities).
Covered: a renewal year with a changed tier; a returning lapsed member; a part payment and its rest; an exemption alone and with a part payment;
five confirmations and three renewals at once; two workers lapsing, reminding and issuing at once; a reminder settled before it is queued,
while queued and just before sending, and its job retried; nothing issued by the worker or by opening a page; every kind of unclear evidence, with
the lists and the prices agreeing; every role; another member's dues; self-approval; and attempts to go around the code in the database. An axe scan
of eleven screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p16`.

**Upgrade from P15, rehearsed:** no existing record changed. Of P15's 383 database tests, 380 passed on the new tables. One counts protected
tables, now 33 instead of 32, one lapses a paid-up member, which the new rule refuses on purpose, and one needs a setup step that the rehearsal
leaves out. The local development database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** the role matrix, page list, protected table count and start-up settings include P16. The database test that lapsed a
paid-up member now expects a refusal, and two directory tests end a period instead of lapsing someone. The photo test now waits until the
photo is added before it reloads; the reload could cut off the upload. The sample data has a renewed member.

**Not verified:** a real payment, since none can be taken; payments in the tests are invented records. Passing time was imitated by changing dates in
the test database. A delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. Going back to P15
was not rehearsed. MIG-05 is only instructions: nobody at ICF Nigeria has used or approved them. No acceptance test has been run.

**Limits:** no online payment or receipt until P17 to P21, so MEM-11 is not complete. January runs on the interim register, and its import is P24.
Someone who never confirms dues never lapses automatically. An exemption covers the whole balance and cannot be undone. A reminder
already handed to the email provider cannot be stopped. People without an account get no reminder.

**Decisions needed:** **D01 before 1 January 2027.** D03 for the dates, grace, lapsing and reactivation; D07 for part payment and exemptions; D24
for reminder days, words and the fields of the unpaid list.

**Suggested next step:** P17, starting an online payment. It needs D09.

## 25 December 2026: P15 fees, invoices and activation

**Done:** Finance or Membership prepares a fee schedule and the President approves it. Approved versions never change. The Finance Director
previews and issues each invoice; the portal works out the tier from reviewed evidence and holds anyone unclear. An issued invoice keeps its own
copy of everything and can only be voided and replaced. Other purposes have their own invoices and never affect membership. Members and approved
applicants see their invoices and balance. A pending member becomes active only through one recorded, automatic step that needs every condition at
once. See [decision 17](decisions/0017-fees-invoices-and-activation.md). Added migration `0011` and the setting `INVOICES_MODE`, closed by
default and refused when open in staging and production. No new package. No real fee, tier or date was entered.

**Verified on this computer (parts of UAT-FIN-01 to 04, UAT-MEM-04 and UAT-MEM-10, developer checks only, invented data):** format, lint, type
check, 356 unit tests (48 new), 383 database tests (27 new), 104 browser tests (2 new), build and dependency audit (0 vulnerabilities).
Covered: outdated, future, stopped and unapproved fees; the right tier for valid, expired and not claimed; every kind of unclear evidence held;
evidence, name, Chapter ID and fees changed after issue; a preview that went out of date; six invoices at once and five attempts at one; void
and replace; activation refused when unpaid, short by the smallest unit, paid for another purpose, on a void invoice, by exemption, without a
Chapter ID, or with changed evidence; five activations at once; approving one's own fees; every role; other people's invoices; and attempts to go
around the code in the database. An axe scan of nine screens at 390, 768 and 1440 pixels found no violations. Screenshots are in
`docs/evidence/p15`.

**Upgrade from P14, rehearsed:** no existing record changed. Of P14's 356 database tests, 350 passed on the new tables. One counts protected
tables, now 32 instead of 31, and one needs a setup step that the rehearsal leaves out. The other four approve or issue incomplete fees and
invoices, which the new rules refuse on purpose. The local development database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** the role matrix, protected table count, page list and start-up settings include P15; four older fee and invoice
fixtures are now complete; one sentence on an approved application changed.

**Fixed on the way:** invented applicants in different test files could share a phone number, which the portal rightly reported as a duplicate;
the sample data had no privacy request, so one test passed only in a certain order.

**Not verified:** a real payment, since none can be taken; payments in the tests are invented records. A delivered email, any server, CI on
GitHub, screen readers, a real phone, and browsers other than Chromium. Going back to P14 was not rehearsed. No acceptance test has been run.

**Limits:** no new applicant can become active outside the tests, because the Chapter ID format (D06) and payments (P17 to P20) are missing. A
paid renewal does not extend a term until P16. Tiers depend only on the ICF Global status. Naira only. If the tier changes after payment, a
person must look and nothing is settled automatically. An organisation that pays gets no message. The first status of an imported member is still
set by the migration, without an activation.

**Decisions needed:** D02 for tiers, amounts, whether credentials matter and who approves fees; D03 for dates and every activation condition;
D06 for the Chapter ID; D07 for part payment, overpayment, exemption and zero fees.

**Suggested next step:** P16, renewals. It needs D03 and D24.

## 24 December 2026: P14 profile, member directory and privacy requests

**Done:** A member edits their photo, biography, niche, LinkedIn, phone, place, birthday and sharing choices, and sees a preview of what others
would see. A name correction joins the review queue. Missing details are listed as optional tasks. Current members can search the directory by
name or niche and filter by country, state and verified credential. Everyone starts hidden. Anyone who signs in can send a privacy request, which
Membership assigns and the Director answers. See [decision 16](decisions/0016-profile-and-directory.md). Added migration `0010` and the setting
`DIRECTORY_MODE`, closed by default and refused when open in staging and production. No new package.

**Verified on this computer (parts of UAT-MEM-13, 14, 15, 18, UAT-SEC-02 and UAT-SEC-08, developer checks only, invented data):** format, lint,
type check, 308 unit tests (15 new), 356 database tests (28 new), 102 browser tests (7 new), build and dependency audit (0 vulnerabilities).
Covered: protected details added to the form and ignored; an old window and two saves at once; every role; pending, lapsed, suspended, closed and
joined records, and terms not started or ended; hidden values searched for in the raw answer to page, data and CSV requests; guessed export
addresses; photos asked for by the wrong person; the hourly limits; privacy requests handled by the wrong person, the person who asked, and two
people at once. An axe scan of eight screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p14`.

**Upgrade from P13, rehearsed:** no existing record changed. Of P13's 328 database tests, 326 passed on the new tables. The other two failed for
known reasons: one counts protected tables, now 31 instead of 30, and one needs a setup step that the rehearsal leaves out. The local development
database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** the role matrix, protected table count, page list and start-up settings now include P14.

**Fixed on the way:** a profile without a country could not be saved; a list on the staff page was not marked up correctly for screen readers.

**Not verified:** a delivered email, any server, CI on GitHub, screen readers, a real phone, browsers other than Chromium, and speed with a real
number of members. The P13 screens were not opened on the upgraded database, only its database tests. No acceptance test has been run.

**Limits:** limits slow down copying but cannot prevent it. Staff cannot edit a member's ordinary fields. Privacy answers have no deadline or
attached file, and nothing is deleted or exported automatically. When the only Director asks something, a second one must answer.

**Decisions needed:** D05 for the fields shown, starting hidden and the birthday; D15 and D21 for who handles privacy requests, the deadline, the
notice and retention; D02 for tiers; D03 and D28 for what each status may edit.

**Suggested next step:** P15, dues and invoices. It needs D02 and D03.

## 24 December 2026: P13 member identity, protected changes and Chapter status

**Done:** Membership has a searchable list of members and one page for each, with Chapter ID, Global status, Chapter status and billing status kept
apart, and the full history. A new Global ID or credential, joining a duplicate, offering a record to an account and moving an account to a new
email each need a second person. The Director asks for a suspension, its end or a closure, and the President decides. An existing member can be
invited to claim their record. Anyone can change their sign-in email. What a member can open now follows their Chapter status on every request. See
[decision 15](decisions/0015-identity-and-status.md). Added migration `0009` and the setting `STATUS_CHANGES_MODE`, closed by default and
refused when open in staging and production. No new package.

**Verified on this computer (parts of UAT-MEM-05, 06, 08, 09 and 14, developer checks only, invented data):** format, lint, type check,
293 unit tests (34 new), 328 database tests (28 new), 95 browser tests (6 new), build and dependency audit (0 vulnerabilities).
Covered: every pair of Chapter statuses, allowed or refused; status changes refused by the database without an approved request; a new Global ID,
a renewed one, a removed one and a new credential, each with the same Chapter ID; an invoice kept through a new Global ID; two approvals at once;
two members and one Global ID; two offers to one account; two merges of one duplicate; eight kinds of suspicious merge, each held and audited
with nothing changed; expired, cancelled, declined, reused and other people's invitations; expired and reused email links; an address taken
meanwhile; every role. An axe scan of six screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p13`.

**Upgrade from P12, rehearsed:** no existing record changed. Of P12's 300 database tests, 298 passed on the new tables. The other two failed for
known reasons: one counts protected tables, now 30 instead of 29, and one needs a setup step that the rehearsal leaves out. The local development
database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** Membership may now add evidence files; browser test members have a member record; one test of "the next term" uses
another invented member, because the first now has a current term; the staging start-up test closes status changes.

**Fixed on the way:** a heading on the President's page skipped a level; a request did not say who decides it.

**Seen once:** the module boundary unit test failed while both local servers were starting, and passed in the full run straight after. The
message was not kept; a time limit under load is the likely cause.

**Not verified:** a delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. A joined record's
receipts and certificates were not tested one by one, only its invoices. Going back to P12 was not rehearsed. No acceptance test has been run.

**Limits:** a joined record cannot be separated. Two records that both have a Chapter ID cannot be joined. Tiers cannot change (D02). Lapsing,
renewal and activation do not exist yet (P16, P18). The directory, events, certificates and billing pages follow the status, but are still
placeholders. A member who lost both their email and their second step has no route yet.

**Decisions needed:** D28 for suspension, closure, reopening and appeal; D03 for what each status opens; D15 for the draft approvers; D06 for new
Chapter IDs and for two records that both have one; D02 for tiers.

**Suggested next step:** P14, profile and member directory. It needs D05.

## 24 December 2026: P12 imports

**Done:** Membership can add a CSV of the Chapter Master List or a dated ICF Global report, match its columns and have every row checked in a
holding area. The Director decides about possible duplicates, approves someone else's file with a reason, sees totals that add up and downloads the
log. See [decision 14](decisions/0014-imports.md). Added migration `0008` and the setting `IMPORTS_MODE`, closed by default. No new package.

**Verified on this computer (UAT-MEM-07, UAT-MEM-08 and part of UAT-MIG-03, developer checks only, invented data):** format, lint, type check,
259 unit tests (51 new), 300 database tests (23 new), 89 browser tests (3 new), build and dependency audit (0 vulnerabilities).
Covered: conflicting, missing, duplicate and repeated rows; the same file and the same rows again; two approvals at once, and two files with one
Chapter ID; a record that changed after the check; an older report; the approver's own file and own record; every role and a visitor; damaged,
disguised and oversized files; formulas in a download; a repeated and a lost job; 5,000 rows. Members, invoices and terms stayed as they were
unless a row was approved. An axe scan of six screens at 390, 768 and 1440 pixels found no violations. Screenshots are in `docs/evidence/p12`.

**Upgrade from P11, rehearsed:** no existing record changed. Of P11's 277 database tests, 275 passed on the new tables. The other two failed for
known reasons: one counts protected tables, now 29 instead of 24, and one needs a setup step that the rehearsal leaves out. The local development
database was then upgraded with every existing record unchanged.

**Tests changed on purpose:** plain text is now an accepted type, for import files only; the job queue for imports is open; the staging start-up
test closes imports, as it already did for applications.

**Fixed on the way:** status labels in tables no longer break inside a word.

**Not verified:** any real file or format, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. Going back to
P11 was not rehearsed; decision 14 gives the steps. No acceptance test has been run.

**Limits:** two member records cannot be joined (P13). Payment history is not imported (P23). A commit cannot be undone in the portal. Production
refuses to commit a Master List until P38. The holding area has no deletion date until D21.

**Decisions needed:** D04 for the real files, D06 for new Chapter IDs and who receives one, D15 for who uploads and approves, D03 and D28 for
statuses in the list, D21 for retention.

**Suggested next step:** P13, identity and evidence. It needs D06.

## 24 December 2026: P11 application review

**Done:** Membership has a searchable list with a "Needs attention" count, and a review page with answers, documents, possible duplicates, versions
and history. The Director approves or declines. Support can assign, record what a document shows and ask for information. The applicant replies and
sends again. The Board sees totals only. An approval creates a pending member record and nothing else, and is held while no fee is approved. See
[decision 13](decisions/0013-application-review.md). Added migration `0007`. No new package or setting.

**Verified on this computer (UAT-MEM-03, developer checks only):** format, lint, type check, 208 unit tests (8 new), 277 database tests (20 new),
86 browser tests (3 new), build and dependency audit (0 vulnerabilities).
Covered: request, reply and approval with person, time and reason; every role and a visitor; two decisions at once; a stale screen; a person's own
application; approval with missing findings or unchecked duplicates; no invoice, Chapter ID, term or member access after approval; decision reasons
kept from the applicant; versions that cannot be changed. An axe scan of seven screens at 390, 768 and 1440 pixels found no violations.
Screenshots are in `docs/evidence/p11`.

**Upgrade from P10, rehearsed:** no existing record changed, and applications already sent kept their answers as version 1. Of P10's 257 database
tests, 255 passed on the new tables. The other two failed for known reasons: one counts protected tables, now 24 instead of 22, and one needs a
setup step that the rehearsal leaves out. The local development database was then upgraded with every existing record unchanged.

**Fixed on the way:** an application sent by P10 during an upgrade would have been missing from the list; a database rule now records its version.
A refused form no longer loses what was typed. Unit tests now have 20 seconds each, because slow loading failed five when all suites ran at once.

**Not verified:** a delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. Going back to P10
was not rehearsed. No acceptance test has been run.

**Limits:** no invoice can be created yet (P15), so every approval stops at a pending record. A decision cannot be undone, and a declined person cannot
apply again. A document finding does not verify a credential or Global ID (P13).

**Decisions needed:** the Board's written confirmation of D10, and whether a declined person may apply again; D15 for what support may do; D02 for fees.
D05, D18, D19 and D21 still keep real applications closed.

**Suggested next step:** P12, imports. It needs D04 and D06.

## 24 December 2026: P10 membership application

**Done:** a person can ask to join with an email address, choose a password through the emailed link, fill in four steps, add documents,
send once, follow progress and withdraw. Membership gets one email, a message in the portal and a read-only waiting list that flags possible
duplicates. See [decision 12](decisions/0012-membership-application.md). Added migration `0006` and three settings: `APPLICATIONS_MODE`,
`MEMBERSHIP_ALERT_EMAIL` and `PRIVACY_NOTICE_VERSION`. No new package.

**Verified on this computer (UAT-MEM-01 and UAT-MEM-02, developer checks only):** format, lint, type check, 200 unit tests (43 new), 257 database
tests (31 new), 83 browser tests (9 new), build and dependency audit (0 vulnerabilities).
Covered: the whole journey on a phone-sized screen, with sign-out and return; five starts, five first saves and five submissions at once; emails
repeated after the worker stops mid-send; malformed, oversized and scripted input; every role and a visitor against each command and page; a copied
form request; stale tabs; other people's documents; closed applications. An axe scan of seven screens at 390, 768 and 1440 pixels found
no violations. Screenshots are in `docs/evidence/p10`.

**Upgrade from P09, rehearsed:** no existing record changed. Of P09's 226 database tests, 224 passed on the new tables. The other two failed for
known reasons: one counts protected tables, now 22 instead of 20, and one needs a setup step that the rehearsal leaves out.

**Fixed on the way:** wrapped status labels in tables were aligned to the wrong side on wide screens.

**Not verified:** a delivered email, any server, CI on GitHub, screen readers, a real phone, and browsers other than Chromium. No acceptance test
has been run.

**Limits:** Membership cannot open or decide an application yet (P11). Drafts, and accounts that were started but never used, are kept until D21.
SEC-08 stays Waiting: only the notice link, its placeholder and the record of agreement exist. Before going back to P09, close applications and let
the message queue empty, because the older worker cancels messages it does not know. This was read in its code, not rehearsed.

**Decisions needed:** D05 for the fields, D18 for the mailbox and email service, D19 for real uploads, D21 for the privacy notice and retention, and
whether a declined person may apply again (part of D10).

**Suggested next step:** P11, eligibility review.

## 24 December 2026: P09 private files, background jobs and messages

**Done:** private storage for six kinds of file, with quarantine, checks, one access list and two-minute download links. Every email now
goes through one queue that holds only a reference, with new page and plain-text templates. New pages: Messages for everyone signed
in, and Background jobs for the super admin. See [decision 11](decisions/0011-private-files-and-messages.md) and the
[failed jobs runbook](runbooks/failed-jobs.md). Added migration `0005`, the setting `SCAN_MODE` and the package `sharp`.

**Verified on this computer (UAT-SEC-07 and UAT-OPS-05, developer checks only):** format, lint, type check, 157 unit tests, 226 database
tests (41 new), 74 browser tests (5 new), build and dependency audit (0 vulnerabilities).
Covered: a renamed program, the standard test virus, scripts, locked, damaged, oversized and enormous files; tricky names; every role
and a visitor against each kind of file; changed, copied and bare links. The two-minute limit was tested by calculation, not by waiting.
Messages: three workers at once, a failure and retry, a stop just after sending, no email service, and a job that used its last attempt
and was queued again by the super admin. An axe scan of the three new screens and one email at 390, 768 and 1440 pixels found no
violations. Screenshots are in `docs/evidence/p09`.

**Upgrade from P08, rehearsed:** no existing record changed. An email queued by P08 was delivered by the new worker. A message queued by the new
version waited untouched while P08 ran, then went out. Of P08's 185 database tests, 183 passed on the new tables. The other two failed for
known reasons: one counts protected tables, now 20 instead of 19, and one needs a setup step that the rehearsal leaves out.

**Fixed on the way:** the queue library would have sent only one email every two seconds. It now carries on while more are waiting.

**Not verified:** a real email, storage or scanning service, delivery to an inbox, any server, CI on GitHub, screen readers, and browsers
other than Chromium. No acceptance test has been run.

**Limits:** the local scanner knows only the test virus, so real uploads stay closed until D19. If the worker stops just after an email is
accepted, only the provider can prevent a second copy, so D18 must require a unique key for each message. Nobody is alerted to a failed job yet
(OPS-04). No feature uses files yet: the only upload page is a sample that does not exist on a real server.

**Decisions needed:** D15 for staff access to files, D18, D19, and D21 for how long each kind of file is kept.

**Suggested next step:** P10, the membership application.

## 24 December 2026: P08 sign-in, staff access and audit

**Done:** screens for forgotten password, email confirmation, two-step setup, code and backup-code sign-in, ending sessions and changing
a password. Staff and Board roles now work, but only in a browser that entered a code. The President and Secretary give access
together and either removes it at once. An audit history page, one ownership check and one export guard for later features. See
[decision 10](decisions/0010-access-control.md) and the [access runbook](runbooks/staff-access.md). Added migration `0004` and the
package `uqr`, which draws the QR code in the browser.

**Verified on this computer:** format, lint, type check, 107 unit tests, 185 database tests (49 new), 69 browser tests (20 new),
build and dependency audit (0 vulnerabilities).
Covered: all 12 roles and a visitor against every permission, protected page and kind of personal record; a staff action copied
and sent directly by a member and by a visitor; reused codes, backup codes and links; repeated guessing from different addresses;
self-approval; five approvals at once; two officers removing each other at once; the limits of the super admin; a removed officer's open browser refused on the next
request; app, worker and migration refusing to start on staging settings while test accounts exist. An axe scan of 12 screens at
390, 768 and 1440 pixels found no violations. An upgrade from P07 changed no existing record, and the 136 database tests of
P07 then passed on the new tables. The first-officers command was run from the build: it worked once and then refused.
Screenshots are in `docs/evidence/p08`.

**Fixed on the way:** after an ordinary sign-in, people landed on the email confirmation page. The browser tests caught it.

**Then changed at the product lead's request:** sessions end after 20 minutes without activity or 8 hours at most (was a fixed 12 hours), with a warning dialog two minutes before, three wrong passwords block an account
for 15 minutes (was ten), and the IT administrator, now shown as Super admin (IT), approves whatever concerns the President or Secretary.

**Changed for users:** idle sessions end, and people cannot switch two-step verification off.

**Not verified:** a real authenticator app or phone (codes were calculated by the tests), a delivered email, screen readers, browsers
other than Chromium, any server, and CI on GitHub. No acceptance test has been run.

**Open:** the role matrix, including the super admin's power, is still a draft (D15). If both the President and Secretary are gone, nobody
can ask for a successor. The long application form (P10) should save drafts, because an unanswered warning loses unsaved text.

**Suggested next step:** P09, private files and email.

## 24 December 2026: P07 database for members, money, events and records

**Done:** 44 empty tables and one calculated view, added by migrations `0002` and `0003`. No existing table changed. The database now
refuses duplicates, rewritten history, self-approval, money posted twice and allocations beyond a payment. Verified facts are kept
apart from claims. See the [data dictionary](data-dictionary.md) and [decision 9](decisions/0009-rules-in-the-database.md), which
holds the plan for going forward and back. `npm run db:seed` also adds invented records, marked SAMPLE, for all roles and edge cases.
It refuses staging and production.

**Verified on this computer:** format, lint, type check, 97 unit tests, 136 database tests (125 new), 49 browser tests, build and
dependency audit. Migrations ran from empty and twice. An upgrade of a P06 database kept its 12 accounts and roles unchanged, and
the 11 database tests of P06 then passed against the new tables. Overlapping posts and allocations were tried six at a time.

**Fixed on the way:** browser tests reused accounts left by the database tests. They now start from an empty test database.

**Not verified:** CI has never run on GitHub. No server, no restored backup and no realistic volume. No screen uses these tables yet.

**Left empty for ICF Nigeria:** fees (D02), term dates (D03), Chapter ID format (D06), attendance rule (D11), event audience (D12).
Stricter readings chosen until answered: the requester never approves (D27), and every refund, chargeback or exemption needs
approval (D07). Chapter status steps are a draft (D03, D28).

**Suggested next step:** P08, roles, two-step verification and access.

## 24 December 2026: P06 signed-in areas

**Done:** protected pages for applicants, members, staff and the Board in one shared frame, driven by a single route list. Added
menus by role, a `/join` page, honest page states and a reusable work queue. Applicants gained permission to open their own
application area. A member's profile page shows their own account from the database.

**Not open, and labelled so:** applications, dues, directory, events, certificates, every staff tool and Board figures. They have
no data until P07 and later steps. The queue is shown with invented records in the style guide only.

**Verified on this computer:** format, lint, type check, 97 unit tests, 11 database tests, 49 browser tests, build and dependency
audit. All 12 roles and a visitor were tried on all 13 protected pages by direct address, against a list written by hand from the
role matrix. Staff and Board test accounts completed real two-step verification. An axe scan of 12 screens at 390, 768 and 1440
pixels found no violations.

**Not verified:** the loading and error states were tested as components, not by breaking a running page. No screen reader, and
Chromium only.

**Limits:** staff and Board cannot enter until P08 adds the two-step verification screens. The role matrix is still a draft (D15).

**Suggested next step:** P07, the database for membership, money, events and records.

## 24 December 2026: P05 portal entry page

**Done:** the home page now has an action panel, the joining steps from the proposal, a responsive menu and a footer. Six
optional settings hold the public links, and unconfirmed ones are shown as not available. No analytics, figures or testimonials.

**Verified on this computer:** format, lint, type check, 74 unit tests, 11 database tests, 32 browser tests, build (also without
settings) and dependency audit. Browser tests cover links unset and set, every internal link, the phone menu by keyboard and
without scripts, reduced motion and photo size. An axe scan found no violations at 390, 768 and 1440 pixels, and the screens
were reviewed by eye.

**Speed:** simulated phone at 400 kbit/s with 400 ms delay, two runs. The main photograph appeared after 3.7 seconds; it took
11.9 before this step. The first text appeared after 1.7 seconds.

**Not verified:** a screen reader, browsers other than Chromium, a real phone network, or real ICF Nigeria addresses. UAT-UX-04 stays
partial until the website links to the portal and the Join and Renew journeys exist.

**Answered by the product lead:** the official website is icfnigeria.org. The portal does not link to it for now, because a new site
is being developed, so `WEBSITE_URL` stays empty. Join, Renew and Events stay "Not open yet". The three joining steps go ahead as
written.

**Waiting for ICF Nigeria:** the support page and the privacy notice (D17, D21). The Membership Director's own confirmation of the
joining steps has not been seen; add its date here when it is received.

**Suggested next step:** P06.

## 24 December 2026: white logo

**Done:** made an all-white logo from the supplied file's own outline, for dark areas, and added it to the style guide. It is a
1200 pixel PNG, not a vector. ICF Nigeria has not confirmed it against its brand guidelines.

**Verified on this computer:** format, lint, type check, unit tests, build and browser tests. Database code did not change, so its
tests were not run.

**Suggested next step:** P05, the public entry page.

## 24 December 2026: P04 design system

**Done:** central design tokens, shared components, `/style-guide` (refused in production), and a new home page hero with the
supplied logo and five generated photographs. The interface uses the logo's indigo and cyan, as the product lead reported the
Board approved. See [design](design.md), [decision 7](decisions/0007-design-system.md) and [decision 8](decisions/0008-brand.md).

**Verified on this computer:** format, lint, type check, 82 unit and database tests, 24 browser tests, build and dependency audit.
Every approved colour pair meets its contrast target. An axe scan of the home, sign-in and style guide pages found no
violations at 390, 768 and 1440 pixels. Screens at those sizes were reviewed by eye. Nothing was clipped at 320 pixels either.

**Not verified:** no person has tested with a screen reader, and only Chromium was used. The production refusal is proven by a unit
test, not on a server. The Join and Renew journeys do not exist yet, so UAT-UX-01 stays partial and UAT-UX-03 stays waiting.

**Still needed for D22:** a copy of the Board's written approval, ICF's brand guidelines, and confirmation of the fonts.

**Suggested next step:** P05, the public entry page.

## 24 December 2026: P03 architecture, hosting and contracts

**Done:** recorded [hosting](decisions/0005-hosting.md) (proposed only) and
[outside services](decisions/0006-provider-adapters.md), plus [contracts](contracts.md), the
[operations plan](operations.md) and [dependencies](dependencies.md). The stack itself was bootstrapped in the foundation
step. Payment keys of an unrecognised type are now refused at startup. Next.js no longer edits `AGENTS.md` when the
development server starts.

**Found from public pages and DNS only:** the website is WordPress with WooCommerce on Hostinger. Zoho Mail receives the
email, and no DMARC record was found. Account holders are unknown.

**Verified on this computer:** format, lint, type check, 50 unit and database tests, 16 browser tests, build and dependency
audit (no known vulnerabilities). The development server answered on the health, home and member addresses and left
`AGENTS.md` unchanged. A clean clone of commit 75eaac7 was installed, built and stripped of development packages; its
migration, app and worker then ran. That clone did not include this step's changes.

**Not verified:** CI has never run on a hosted repository, and nothing has run on a server. Workload figures are our
assumptions. Paystack's webhook details come partly from search results, because its developer pages could not be opened;
confirm them in P17.

**Waiting for ICF Nigeria:** website and hosting access, D17 (hosting), D18 (email), D20 (support and incidents), and the
Gate 0 answers.

**Suggested next step:** Gate 0 answers. Only items in Gate 0 section 8 may be built meanwhile, each with approval.

## 24 December 2026: P02 business rules, roles and Gate 0

**Done:** drafted five workflow maps, separate Global, Chapter and billing statuses, the permission matrix with ownership and
delegation limits, and the [Gate 0 sheet](gate-0.md). Added decisions D27 to D29. No application code changed.

**Verified:** every diagram renders, and a unit test confirms the Gate 0 sheet covers every decision in the register.

**Gate 0 is not passed.** No owner has signed, no policy is decided, no sample has arrived and no infrastructure review has
been done. The code's area-level permissions are still provisional.

**Suggested next step:** collect the Gate 0 answers. Meanwhile P03 can record what remains of the architecture plan, and only
the items in Gate 0 section 8 may be built, each with approval.

## 24 December 2026: P01 engineering rules and records

**Done:** reconciled `AGENTS.md`; added `traceability.csv`, the data dictionary, acceptance testing guide, decision index and
template, runbooks, wider ignore rules and a guarded `npm run db:reset`. Prepared the January decision request and blank
register in `docs/january-pack/` (kept out of Git).

**Verified:** all 81 requirements have a proposed owner, phase and test ID, enforced by a unit test. Another test checks the
data dictionary against the schema. Format, lint, type check, unit, integration and browser tests, and the build pass.
The register was tested in Excel with invented full, part, duplicate, unmatched, unapproved and over-payments.

**Rules file:** Antigravity's documentation says it reads a root `AGENTS.md`. Claude Code reads it through `CLAUDE.md`.

**Not verified:** `db:reset -- --yes` was not run, to protect existing local accounts; its refusal cases and the erase
function it uses are tested. The CI workflow has still never run. No acceptance test has been run.

**Waiting for ICF Nigeria:** D01 before 1 January 2027, then D15, D16 and D26. Owners in `traceability.csv` are proposals.

**Suggested next step:** P02, workflow maps, role matrix and the Gate 0 decision sheet.

## 24 December 2026: P00 requirements audit

**Done:** read the full proposal and three discovery submissions. Recorded 81 requirements, 10 conflicts and 26 decisions in
[the register](requirements.md), which replaces the first-pass register and the separate open questions file. The
requirement IDs were renumbered.

**Verified:** IDs are unique, every dependency exists, none are circular, and no Release 1A item depends on 1B.

**Accepted by:** the product lead. ICF Nigeria's directors, IT reviewer and Board have not reviewed it yet.

**Suggested next step:** P01, to add owners and test IDs, alongside the January decision (D01).

## 24 December 2026: foundation

Covers parts of P01 and P03, and thin parts of P04 to P09. P00 followed it. Gate 0 sign-offs are still due.

**Built:** project configuration, database and migrations for accounts, roles and audit, sign-in, permissions, job queue
and worker, email capture, local storage, a mock payment gateway, minimal pages, tests, CI workflow and documentation.

**Verified on Windows with PostgreSQL 17.12:** format, lint, type check, unit, integration and browser tests, production
build, clean package install, and one password-reset email carried from request to queue to worker to disk.

**Not verified:** the CI workflow (no GitHub repository yet), release steps, any deployed environment, screen readers, and
browsers other than Chromium.
