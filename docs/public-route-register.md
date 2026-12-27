# Public route register

State on 27 December 2026. "Proposed" pages do not exist yet. The list that the program and its tests use is `src/app/routes.ts`.

## 1. Pages for every visitor

| Address                                                            | Page                                | State                            | Step     |
| ------------------------------------------------------------------ | ----------------------------------- | -------------------------------- | -------- |
| `/`                                                                | Home                                | Exists, moves into the frame     | W02, W06 |
| `/#how-to-join`                                                    | How to join, on the homepage        | Exists, must keep working        | W06      |
| `/about`                                                           | ICF Nigeria                         | Proposed                         | W08      |
| `/leadership`                                                      | Leadership                          | Proposed                         | W08      |
| `/membership`                                                      | About the members' directory        | Proposed. No member is shown     | W08      |
| `/become-a-member`                                                 | How to become a member              | Proposed. Leads to `/join`       | W08      |
| `/join`                                                            | Membership application, first step  | Exists, portal function          | -        |
| `/news`, `/news/[address]`                                         | News and articles                   | Proposed                         | W07, W08 |
| `/icw`                                                             | International Coaching Week         | Proposed                         | W07      |
| `/events`, `/events/[id]`                                          | Public events                       | Exists, portal function          | -        |
| `/gallery`                                                         | Gallery                             | Proposed                         | W08      |
| `/shop`                                                            | Shop, without selling               | Proposed                         | W08      |
| `/faq`                                                             | FAQs                                | Proposed                         | W08      |
| `/contact`                                                         | Contact us                          | Proposed. The form is `/support` | W08      |
| `/search`                                                          | Search                              | Proposed                         | W03      |
| `/support`, `/terms-and-conditions`, `/privacy`                    | Support and legal                   | Exists                           | -        |
| `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email` | Sign in and account recovery        | Exists, portal function          | -        |
| `/activate`, `/activate/confirm`, `/events/place`, `/email-change` | Links from emails, account requests | Exists, portal function          | -        |

## 2. Never public

`/application`, `/member`, `/payment`, `/staff`, `/board`, `/measures` and everything below them: 73 pages. Each checks permission on the server, for each person and request. They stay out of the website menu, search and sitemap. The addresses below `/api` stay as they are, and the website adds none. `/style-guide` does not exist in production.

## 3. Conflicts

**No proposed address exists already.** These are close to each other:

| Address                           | Close to                       | Answer                                                                                       |
| --------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `/membership`                     | `/member`, `/staff/membership` | Different pages. The menu names it "Member directory" and the page says that members sign in |
| `/become-a-member`                | `/join`, `/#how-to-join`       | It explains. Only `/join` starts an application                                              |
| `/contact`                        | `/support`                     | Contact shows addresses and links to the one form that exists                                |
| `/faq`                            | `/support`                     | Coaching and the chapter in one, help with the portal in the other                           |
| `/events` on the website of today | `/events` here                 | Same address, other content. Its single events have other addresses                          |

## 4. Old addresses of icfnigeria.org

Kept where possible, so that links and search results still work. The rest needs a forward when the domain changes. That belongs in the web server (`deploy/server/Caddyfile`), so the portal's settings stay as they are. Nothing is set up yet.

| Old address                                                                | Number | New address                             |
| -------------------------------------------------------------------------- | ------ | --------------------------------------- |
| `/about/`, `/leadership/`, `/membership/`, `/become-a-member/`, `/events/` | 5      | The same                                |
| `/faq/`, `/contact/`, `/gallery/`, `/shop/`                                | 4      | The same                                |
| `/blog/` and articles directly below `/`                                   | 14     | `/news` and `/news/[address]`           |
| `/icwconference/` and four older pages about ICW                           | 5      | `/icw`                                  |
| `/event/...`                                                               | 5      | `/events`                               |
| `/photo-collection/...`                                                    | 2      | `/gallery`                              |
| `/product/...`                                                             | 3      | `/shop`                                 |
| `/3d-flip-book/...`                                                        | 2      | `/icw`, if the brochure is still wanted |
| `/member/...`                                                              | 55     | `/membership`. The personal pages end   |
| `/cart/`, `/checkout/`, `/blog-wpdiversion/`                               | 3      | None. Open orders need an answer first  |
