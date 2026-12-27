# Public route register

State on 27 December 2026, after W02. "In preparation" means that the address opens a page that says only that. The list that the program and its tests use is `src/app/routes.ts`. The addresses follow the brief of W02, which replaced four that W01 proposed.

## 1. Pages for every visitor

| Address                                                            | Page                                                             | State                                        | Step       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------- | ---------- |
| `/`                                                                | Home                                                             | Exists, in the website frame                 | W04 to W07 |
| `/#how-to-join`                                                    | How to join, on the homepage. Also "How to Become a Member"      | Exists, must keep working                    | W07        |
| `/about`                                                           | ICF Nigeria                                                      | In preparation                               | W08        |
| `/leadership`                                                      | Leadership                                                       | In preparation                               | W08        |
| `/membership-directory`                                            | About the members' directory. No member is shown                 | In preparation                               | W08        |
| `/join`                                                            | Membership application, first step                               | Exists, portal function                      | -          |
| `/news-and-articles`, `/news-and-articles/[address]`               | News and articles                                                | In preparation. Single articles do not exist | W07, W08   |
| Not decided                                                        | International Coaching Week. The menu of W02 has no place for it | Does not exist                               | W07        |
| `/events`, `/events/[id]`                                          | Public events                                                    | Exists, portal function                      | -          |
| `/gallery`                                                         | Gallery                                                          | In preparation                               | W08        |
| `/shop`                                                            | Shop, without selling                                            | In preparation                               | W08        |
| `/faqs`                                                            | FAQs                                                             | In preparation                               | W08        |
| `/contact`                                                         | Contact us. The form is `/support`                               | In preparation                               | W08        |
| `/search`                                                          | Search                                                           | In preparation                               | W03        |
| `/support`, `/terms-and-conditions`, `/privacy`                    | Support and legal                                                | Exists                                       | -          |
| `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email` | Sign in and account recovery                                     | Exists, portal function                      | -          |
| `/activate`, `/activate/confirm`, `/events/place`, `/email-change` | Links from emails, account requests                              | Exists, portal function                      | -          |

## 2. Never public

`/application`, `/member`, `/payment`, `/staff`, `/board`, `/measures` and everything below them: 73 pages. Each checks permission on the server, for each person and request. They stay out of the website menu, search and sitemap. The addresses below `/api` stay as they are, and the website adds none. `/style-guide` does not exist in production.

## 3. Conflicts

**No address of the website was in use by the portal.** These are close to each other:

| Address                           | Close to                       | Answer                                                                       |
| --------------------------------- | ------------------------------ | ---------------------------------------------------------------------------- |
| `/membership-directory`           | `/member`, `/staff/membership` | Different pages. This one explains, and members sign in to see the directory |
| `/contact`                        | `/support`                     | Contact shows addresses and links to the one form that exists                |
| `/faqs`                           | `/support`                     | Coaching and the chapter in one, help with the portal in the other           |
| `/events` on the website of today | `/events` here                 | Same address, other content. Its single events have other addresses          |

## 4. Old addresses of icfnigeria.org

Kept where possible, so that links and search results still work. The rest needs a forward when the domain changes. That belongs in the web server (`deploy/server/Caddyfile`), so the portal's settings stay as they are. Nothing is set up yet.

| Old address                                                               | Number | New address                                             |
| ------------------------------------------------------------------------- | ------ | ------------------------------------------------------- |
| `/about/`, `/leadership/`, `/events/`, `/contact/`, `/gallery/`, `/shop/` | 6      | The same                                                |
| `/faq/`                                                                   | 1      | `/faqs`                                                 |
| `/membership/`                                                            | 1      | `/membership-directory`                                 |
| `/become-a-member/`                                                       | 1      | `/#how-to-join`                                         |
| `/blog/` and articles directly below `/`                                  | 14     | `/news-and-articles` and `/news-and-articles/[address]` |
| `/icwconference/` and four older pages about ICW                          | 5      | Decided in W07                                          |
| `/event/...`                                                              | 5      | `/events`                                               |
| `/photo-collection/...`                                                   | 2      | `/gallery`                                              |
| `/product/...`                                                            | 3      | `/shop`                                                 |
| `/3d-flip-book/...`                                                       | 2      | Decided in W07, if the brochure is still wanted         |
| `/member/...`                                                             | 55     | `/membership-directory`. The personal pages end         |
| `/cart/`, `/checkout/`, `/blog-wpdiversion/`                              | 3      | None. Open orders need an answer first                  |
