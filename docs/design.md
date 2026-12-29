# Design

The Board approved the logo, colours and photographs ([decision 8](decisions/0008-brand.md)). Run the app and open `/style-guide` to see every component and state. The page does
not exist in production.

## Direction

Calm, editorial and direct. Public pages use a short, heavy headline on warm paper, one photograph and an indigo panel holding
the main action. Signed-in areas stay quiet: white surfaces, thin borders, one obvious next step. TACE Global inspired the
energy only; none of its assets, wording or layouts are used.

## Rules

- Colours, type and spacing live only in `src/ui/theme.css`. Approved pairs live in `src/ui/color-pairs.ts`, and a unit test
  recalculates each one.
- Indigo carries links, buttons and focus. Cyan is an accent: under dark text or on dark areas, never text or icons on white.
- Every status has words and an icon. Colour alone never carries meaning.
- Space Grotesk is for reading and controls. Inter 900 is for public headlines only. Both are served by us under OFL-1.1.
- Controls are at least 44 pixels high. Tables become labelled blocks on phones.
- A table shows as blocks until there is room for all its columns. Never let a page or a table scroll sideways.
- While something is sent, use `busy` on the button, never `disabled`: the keyboard's position must stay.
- The place for a message always exists. Hide it with `empty:sr-only`, never with `hidden`.
- Two buttons on one page never have the same words. Give `ActionForm` an `about`.
- A long list has pages, or says where it stops ([decision 38](decisions/0038-loading-messages-and-caching.md)).
- Check new pages at 320 pixels, with text at double size, with a long name and in high contrast.
- Photographs change only when someone asks. Nothing plays by itself. One exception, by the brief of W04: the slides of the homepage. They stand still for people who ask for less movement.
- Write the fewest words that work.

## Logo and photographs

Originals stay in `images/`, outside Git.

| File                                                                       | Use                                                                                                                          | Still useful                                                                  |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `public/brand/icf-nigeria.png`                                             | Header, on white only                                                                                                        | ICF brand guidelines and a vector file                                        |
| `public/brand/icf-nigeria-white.png`                                       | Dark areas: indigo or ink                                                                                                    | Check against ICF brand guidelines. Made by us from the supplied logo's shape |
| `public/hero/` (five photographs, five AVIF sizes each, one WebP fallback) | Home page. Networking also on the sign-in page, community on "Activate your account", coaching on "Forgotten your password?" | Nothing                                                                       |

The photographs are generated. Describe the scene in alternative text, and never present the people as members.

`public/hero/website/` holds WebP copies for the slides of the homepage, which otherwise use the same files. Wishes for better sources are in the [website tracker](website-progress-tracker.md), W04.

Supply a new hero photograph at 1800 by 1500 pixels, with faces away from the bottom right corner. Make AVIF copies (quality 48) 390,
720, 768, 1080 and 1800 pixels wide, and a WebP copy 720 wide.

## Signed-in pages

- List every protected page in `src/app/routes.ts`. Tests fail if a page is missing or checks a different permission.
- Finish the permission check before showing a loading state. Once streaming starts, a refusal can no longer redirect properly.
- Set `inMenu` to true only when the feature works.
- Use the page states honestly: empty means we looked and found nothing, not open means the feature does not exist, and error means
  we could not find out. Never show 0 for something we have not counted.
- Build work lists with `Queue`. The Board page takes totals only.

## Public pages

- Public links come from settings (`WEBSITE_URL`, `JOIN_URL`, `RENEW_URL`, `EVENTS_URL`, `PRIVACY_URL`). Leave each empty
  until ICF Nigeria confirms it. The page then says it is not open or not available, and never shows a dead link.
- Do not link to the current website, icfnigeria.org, while its replacement is being developed (product lead, 24 December 2026).
- The menu and links work before scripts load.
- The only analytics is the portal's own count of page views, without cookies ([decision 56](decisions/0056-counting-page-views.md)). It stays closed on servers until the privacy lead's review (D21). Charts use one colour, indigo, and give the same numbers as a table.
- Support, the terms and the privacy policy are pages of the portal. Legal words stay marked as a draft until they are approved, and production does
  not show drafts ([decision 45](decisions/0045-support-and-legal-pages.md)).
- Words on a photograph need the shade (`bg-shade`, exactly 70 percent black) between them, never a lower opacity of the words. Beside the forms to activate an account and to reset a password the photograph has half its strength, by request of the product lead, so its words stand on an indigo panel. Use `onInk` for the
  fields, and `edgeToEdge` on `PageShell` or `WebsiteFrame` when a page fills the screen.
- Keep the home page light: on a slow phone connection the photograph should appear within 5 seconds. This is our own target
  until D20 is settled. There, phones never get a file wider than 768 pixels. Behind the sign-in form it is 1080 pixels (43 KB), because the
  photograph is drawn wider than the phone.

## Evidence

[Accessibility and speed review](accessibility-review-p35.md), with what was not checked. Screens at 390, 768 and 1440 pixels: [design system](evidence/p04), [entry page](evidence/p05), [signed-in areas](evidence/p06). At 320 to 1440 pixels: [22 pages](evidence/p35).
