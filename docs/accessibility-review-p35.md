# Accessibility and speed review, P35

Date: 26 December 2026. Done by the developer on one computer, with invented data. The aim is WCAG 2.2, level AA. **This is not a certificate**: programs find only part of the problems, and no person with a screen reader or a real phone has tried the portal yet.

## How it was checked

| Check                         | What was covered                                                                                                                                             | Result after the repairs                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Accessibility scan (axe)      | Pages of ten roles and the public pages, at 320, 390, 768 and 1440 pixels                                                                                    | 824 scans, 0 violations                                                      |
| Fit                           | 278 page visits by 11 roles and a visitor, in Chromium and WebKit (the engine of Safari), at four sizes and with the wide text spacing of WCAG 1.4.12        | Nothing sticks out or is cut off                                             |
| Zoom                          | 136 pages with text at 200%, and at 320 x 256 pixels, which equals 400% zoom of a 1280 x 1024 window                                                         | Nothing sticks out                                                           |
| Long names                    | 224 names on those pages replaced by a long one with accents, such as Ọláńrewájú                                                                             | Nothing sticks out                                                           |
| High contrast colours         | 498 buttons and fields on those pages, imitated by Chromium                                                                                                  | Each has an edge. A visible focus mark on the controls checked               |
| Keyboard                      | Every page of six roles: all controls are reached in order, with a visible focus. Skip link. Dialogs hold the focus, close on Escape and give the focus back | Passed. In a 320 x 256 window the dialog scrolls and nothing is out of reach |
| Headings, labels and messages | Heading order, names of areas, double identifiers, repeated button words, places for messages                                                                | No open finding                                                              |
| Screenshots                   | 22 pages, 78 files at the sizes 320, 768 and 1440 (some also 390), in `docs/evidence/p35`                                                                    | A selection was looked at by eye. All were scanned                           |

Dates are shown in Lagos time with the month in words, amounts as NGN with separators, and phone fields accept international numbers. These rules did not change.

## Defects found

_Major_ stops somebody from finishing a task. _Medium_ makes it hard. _Minor_ is untidy.

| ID     | Severity | What was wrong                                                                                                                                                                                                                | Correction                                                                                                | State |
| ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----- |
| P35-01 | Major    | After most decisions the item left the page, and its message and the keyboard's position with it. A screen reader user could not tell whether it had worked                                                                   | The page says at the top what happened, and the focus goes there                                          | Fixed |
| P35-02 | Major    | On 28 pages the place for messages was hidden until there was one. Some screen readers stay silent then                                                                                                                       | The place always exists                                                                                   | Fixed |
| P35-03 | Medium   | About 55 forms gave one general error, away from the field                                                                                                                                                                    | The field is marked, tied to the message and gets the focus, when the refusal is about one field          | Fixed |
| P35-04 | Medium   | A button was switched off while it worked. In WebKit the keyboard's position was lost                                                                                                                                         | The button stays in place and ignores a second press                                                      | Fixed |
| P35-05 | Medium   | Finance approvals and Staff access were 31 and 46 pixels too wide on a 320 pixel phone, more with wide text. Finance and the Board page with wide text only                                                                   | Columns can no longer grow past the screen                                                                | Fixed |
| P35-06 | Medium   | Three wide tables were cut off, one of them on tablets                                                                                                                                                                        | A table shows as blocks until there is room for all its columns                                           | Fixed |
| P35-07 | Medium   | Nothing showed that a page was on its way, and a lost connection gave no usable message                                                                                                                                       | "Loading…" after 0.4 seconds, "Try again" after 12. A lost connection never claims that nothing was saved | Fixed |
| P35-08 | Medium   | Long lists stopped at 50 to 300 records and did not say so                                                                                                                                                                    | Certificates come in pages of 100. Other lists show at most 100 and say so                                | Fixed |
| P35-09 | Medium   | Several buttons on one page had the same words                                                                                                                                                                                | Their names for screen readers include the item                                                           | Fixed |
| P35-10 | Minor    | On phones with very sharp screens the home photograph was 42 KB instead of 27, and appeared after 5.5 seconds on the slowest connection                                                                                       | These phones get the smaller file: 3.7 to 3.8 seconds                                                     | Fixed |
| P35-11 | Minor    | The picture of an event had no size, so the page moved while it loaded                                                                                                                                                        | Size given, and a smaller file for phones                                                                 | Fixed |
| P35-12 | Minor    | In high contrast the two arrows of the home photograph and the bars that hold the place of loading figures had no edge                                                                                                        | They have one                                                                                             | Fixed |
| P35-13 | Minor    | The figures of the Board page stuck out by 17 pixels at double text size                                                                                                                                                      | The number moves under its words                                                                          | Fixed |
| P35-14 | Minor    | The header took 240 pixels of a phone when signed in, and a Chapter ID could break in two at its hyphen                                                                                                                       | One row less, and the ID stays whole                                                                      | Fixed |
| P35-15 | Minor    | In phone lists, a few buttons sit on the left of a cell whose words are on the right                                                                                                                                          | None. Nothing is hidden or hard to press                                                                  | Open  |
| P35-16 | Medium   | On a very busy computer, WebKit showed "Please wait…" or an old list for more than 5 seconds after the answer had arrived. The change was saved. A probe showed that the new page was ready and only waited for the processor | After 4 seconds the form says what happened, and offers to reload the page                                | Fixed |

No blocker is open among what was checked. The tests are in `tests/e2e/accessibility.spec.ts`, `tests/e2e/usability.spec.ts`, `tests/e2e/entry.spec.ts` and `tests/unit/components.test.ts`. Fifteen corrections were broken on purpose. Two were not noticed at first: one test was made stricter and one was added. Now a test fails for each of the fifteen.

## Speed

Simulated phone: 390 pixels wide, very sharp screen, processor four times slower. The portal ran on the same computer, so the real distance to a server is missing. The time is when the main content of the page appeared, on a first visit with nothing kept. "Before" is one run. "After" is the middle of four runs, except the home page: three runs after its last repair.

| Page                | Slow 4G (1.6 Mbit/s, 150 ms): before | After | Slow 3G (0.4 Mbit/s, 400 ms): before | After | Downloaded, after |
| ------------------- | -----------------------------------: | ----: | -----------------------------------: | ----: | ----------------: |
| Home                |                                1.4 s | 1.0 s |                                5.6 s | 3.7 s |            283 KB |
| Join                |                                1.0 s | 0.9 s |                                2.1 s | 2.0 s |            212 KB |
| Sign in             |                                0.8 s | 0.9 s |                                2.1 s | 2.0 s |            224 KB |
| Events              |                                1.0 s | 0.9 s |                                2.0 s | 2.0 s |            210 KB |
| One event           |                                0.9 s | 0.9 s |                                2.0 s | 2.0 s |            215 KB |
| Your membership     |                                1.0 s | 1.0 s |                                2.0 s | 2.1 s |            227 KB |
| Your profile        |                                1.1 s | 1.1 s |                                2.1 s | 2.1 s |            238 KB |
| Renewal             |                                0.9 s | 0.9 s |                                1.9 s | 2.0 s |            233 KB |
| Directory           |                                1.0 s | 0.9 s |                                2.1 s | 2.0 s |            237 KB |
| Receipts            |                                0.8 s | 0.8 s |                                1.9 s | 1.9 s |            231 KB |
| Membership overview |                                1.2 s | 1.1 s |                                2.5 s | 2.5 s |            263 KB |
| Members             |                                0.9 s | 1.0 s |                                2.1 s | 2.1 s |            240 KB |
| Finance overview    |                                1.1 s | 1.1 s |                                2.1 s | 2.0 s |            266 KB |
| Bank transfers      |                                0.9 s | 0.9 s |                                2.0 s | 2.0 s |            233 KB |
| Board overview      |                                1.0 s | 1.0 s |                                1.9 s | 2.0 s |            236 KB |

The repairs were not about speed, and most pages are as fast as before. One of the four runs had two slow results on slow 4G (Join 2.3 s, Events 1.7 s) that the others did not repeat.

**Movement while loading:** at most 0.027 on any of these pages (0.079 before, on Events). Good is under 0.1. A change made during this step raised it to 0.232 for a while. That was found by measuring again, and repaired.

**Limits:** ICF Nigeria has not agreed any time (D20). Our own test fails above 15 seconds or 700 KB on slow 3G.

## Many records

A separate database with 10,000 invented members, removed afterwards. Time to the full answer of the server, without a network:

| Page                                        |           Middle | Slowest |
| ------------------------------------------- | ---------------: | ------: |
| Membership overview                         |           326 ms |  483 ms |
| Members: first page, page 490, one search   | 102, 114, 209 ms |  306 ms |
| Directory: first page, page 800, one search |  115, 205, 77 ms |  251 ms |
| A member's own page                         |            49 ms |  614 ms |
| Finance, accounts, audit, Board, Measures   |      14 to 74 ms |   82 ms |

No query had to change. This is one computer with one visitor at a time. The agreed load on the real server belongs to P37 (OPS-07).

## What browsers may keep

Only the logo and the approved photographs, for one day. All pages and files with personal data stay marked `no-store`. A test checks both.

## Visual comparison

The screens were compared with our own written direction in [design.md](design.md), not with the TACE Global website: the project records no address for it, and a search found none that was certainly theirs. The portal uses the approved ICF Nigeria logo, indigo, cyan and photographs, and no asset, wording or layout of TACE. The Board's nominee has not approved the screens yet (UX-03).

## Not checked

- Real phones and tablets, slow real networks, and Firefox.
- A screen reader. The [script](accessibility-script.md) is for a person who uses one.
- Speech input, screen magnifiers, and people with learning difficulties.
- The PDF receipts and certificates with a screen reader.
- The page of the payment provider. It is not connected.
