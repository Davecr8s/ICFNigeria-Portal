# Public website: findings and plan (W01)

27 December 2026. Every step follows the [preservation policy](portal-preservation-policy.md). Pages are in the [route register](public-route-register.md), words and pictures in the [content register](content-migration-register.md), progress in the [tracker](website-progress-tracker.md). The state of the portal before the website is in the [W00 audit](website/w00-audit.md).

**Status: a proposal. Nothing of the website is built.**

## 1. What exists and is used again

| Part                     | Where                                              | Use for the website                                                                                                                                     |
| ------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage section         | `src/app/page.tsx`, from the heading to the button | "Connect with your coaching community.", the panel "Your membership", five photographs, "How to join" and "Apply for Membership". All of it stays (W06) |
| Design                   | `src/ui/theme.css`, `src/ui`                       | Colours, Inter and Space Grotesk, buttons, fields, states, icons. Used, not changed                                                                     |
| Header and footer        | `src/app/page-shell.tsx`, `src/ui/shell.tsx`       | They belong to the portal and stay. The website gets its own                                                                                            |
| Phone menu               | `src/ui/site-menu.tsx`                             | Its behaviour is the model: it works without scripts and closes with Escape. It has no groups, so the website needs its own component                   |
| Joining, events, support | `/join`, `/events`, `/support`                     | Linked. Nothing is built twice                                                                                                                          |
| Questions and answers    | `src/app/support/answers.ts`                       | Help with the portal stays there. The FAQ page answers questions about coaching and the chapter                                                         |
| Photographs              | `public/hero`, five, in light formats              | Approved, but generated. Good for mood, never as members or events                                                                                      |
| Access                   | `requirePermission` in every protected page        | Not touched. `src/proxy.ts` checks only the password of a practice copy and sets the security policy                                                    |
| Server                   | `deploy/server`: one program behind Caddy          | Website and portal run in the same program and on the same address. No new server is needed                                                             |
| Search engines           | `src/app/layout.tsx`                               | Every page says "do not list". There is no sitemap, description or sharing picture yet (W10)                                                            |

## 2. How the way into membership works today

1. `/join`: name and email. The person gets a link and chooses a password.
2. The form of five steps, with documents. It can be left and continued.
3. The Membership team checks. The Membership Director decides.
4. Finance sends an invoice. A payment counts once it is confirmed.
5. Membership starts. The person can then choose to appear in the directory, which only current members can open.

An existing member uses `/activate`. The website sends people to these pages and explains them. It changes nothing.

**The website of today says something else.** It asks people to get an ICF Global ID, pay ICF Global, pay the chapter and then be admitted. In the portal nobody pays before approval, and an application needs no Global ID. It also names four ways in, one of them with a promise to start certification within 24 months. ICF Nigeria must say which rules are right (D02, D03, D10) before W07 shows them.

**In production, applications, invoices and events are closed on purpose** until their rules are approved. If the website went live now, "Apply for Membership" would say "Not open yet", while the website of today accepts people. Either the rules are approved first, or the setting `JOIN_URL` leads to the present way for a time.

## 3. Structure

| Part                                               | Place                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Pages                                              | `src/app/(website)`: the brackets keep the folder out of the address                   |
| Header, menu, footer, page heading, slider, search | `src/website`                                                                          |
| Words and lists                                    | `src/website/content`, as files with a source, an owner and a state: draft or approved |
| Pictures                                           | `public/hero/website`, so that browsers keep them without a new setting                |

- Content that is not approved shows a clear draft mark here and on staging, and does not appear in production. The legal pages work this way already.
- A new check fails when website code uses the database or a module of the portal. The one exception that is proposed: the existing list of **public** events.
- Search reads the content files and that same list. It never sees members, files or staff pages.
- The security policy stays. So there are no embedded maps, videos or feeds: a picture of ours links to them.

## 4. Steps

| Step | Subject                               | Result                                                                                                                                                                                                                  | Needs first                                  |
| ---- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| W01  | Audit and plan                        | These papers                                                                                                                                                                                                            | Approval                                     |
| W02  | Global header and navigation          | Website frame with grouped menu, phone menu, "Sign In" and "Apply for Membership". The homepage moves into it with its words unchanged. **Built**, with the addresses in the [route register](public-route-register.md) | Done                                         |
| W03  | Website search                        | A panel below the header and a search page that works without scripts, over website content and public events. **Built**                                                                                                | Done                                         |
| W04  | Homepage hero and slider              | A first view with slides that the visitor controls, works by keyboard and stands still for people who ask for less movement. **Built**                                                                                  | Done                                         |
| W05  | Introduction and impact               | Who ICF Nigeria is, and results with their source                                                                                                                                                                       | Figures that somebody confirmed              |
| W06  | Existing portal section               | The whole present section takes its place in the new homepage. `/#how-to-join` keeps working                                                                                                                            | Homepage tests may follow (approved)         |
| W07  | News, ICW, membership steps, partners | Newest articles, International Coaching Week, the steps as the portal does them, partner logos                                                                                                                          | Permission for logos; the rules of section 2 |
| W08  | Inner pages                           | ICF Nigeria, Leadership, Membership, Become a member, News, Gallery, Shop, FAQs, Contact                                                                                                                                | Content; answers 2 and 3                     |
| W09  | Global footer                         | Grouped links, contact details, social pages, legal links                                                                                                                                                               | Confirmed address and email                  |
| W10  | Tests, search engines, accessibility  | Full checks, sitemap, descriptions, sharing pictures, list of old addresses, papers for a release                                                                                                                       | No deployment without its own approval       |

W02 has a simple footer until W09. Each step ends with the comparison in section 6 of the policy, all tests, and pictures at three sizes.

**Way back:** every step is its own commit on `public-website`. The local tag `website-start-w01` marks the state before W01, and `portal-baseline-w00` the portal alone.

## 5. Answers needed

| No. | Question                                                                                                                       | Suggestion                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | May `/events`, `/join`, `/support` and the two legal pages get the website header and footer? The brief counts them as website | Yes. Only the frame around them changes, in about eight page files. Forms, rules and words stay. Sign-in, password and account pages keep the frame of the portal. Risk: low, and existing tests cover them |
| 2   | What does the Shop do?                                                                                                         | Show the three publications without prices and without selling. A basket needs payments and new tables, which W00 forbids                                                                                   |
| 3   | What does the public directory page show?                                                                                      | What the directory is, who can open it and how to sign in. No names and no numbers                                                                                                                          |
| 4   | May homepage and search show public events through the portal's existing list?                                                 | Yes. It is the same list that `/events` shows to everybody. The portal does not change                                                                                                                      |

## 6. Risks

- **Scope:** the proposal does not include this website, a shop or publishing. The Board should confirm ([decision 46](decisions/0046-public-website.md)).
- **Members on the website of today:** 55 people have a public page there. In the portal everybody is hidden until they choose otherwise, and only members can look. The Board should know that the new website will not list them. The privacy lead should look at the present pages (D21).
- **Content is the slow part.** Most pages can be built with drafts, but not published.
- **Two shops, two event lists:** until the change, the old website continues. Nothing is copied automatically.
- **One program:** many visitors of the website use the same server as the portal. W10 measures this.
