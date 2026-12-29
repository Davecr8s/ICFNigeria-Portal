# Public route register

State on 28 December 2026, after W09. The list that the program and its tests use is `src/app/routes.ts`. The addresses follow the brief of W02, which replaced four that W01 proposed.

## 1. Pages for every visitor

| Address                                                            | Page                                                              | State                        | Step       |
| ------------------------------------------------------------------ | ----------------------------------------------------------------- | ---------------------------- | ---------- |
| `/`                                                                | Home                                                              | Exists, in the website frame | W04 to W07 |
| `/#how-to-join`                                                    | How to join, on the homepage. Also "How to Become a Member"       | Exists, must keep working    | W07        |
| `/about`                                                           | ICF Nigeria                                                       | Exists                       | W08        |
| `/leadership`                                                      | Leadership                                                        | Exists                       | W08        |
| `/membership-directory`                                            | About the members' directory. No member is shown                  | Exists                       | W08        |
| `/join`                                                            | Membership application, first step                                | Exists, portal function      | -          |
| `/news-and-articles`, `/news-and-articles/[address]`               | News and articles                                                 | Exist                        | W07, W08   |
| `/international-coaching-week`                                     | International Coaching Week. Reached from the homepage and search | Exists                       | W07        |
| `/events`, `/events/[id]`                                          | Public events                                                     | Exists, portal function      | -          |
| `/gallery`, `/gallery/[album]`                                     | Gallery, with a filter by year, and one page for each album       | Exist                        | W08        |
| `/shop`, `/shop/[item]`, `/shop/cart`                              | Shop, one page for each publication, and a cart without a sale    | Exist                        | W08        |
| `/faqs`                                                            | FAQs                                                              | Exists                       | W08        |
| `/contact`                                                         | Contact us, with its own form for enquiries                       | Exists                       | W08        |
| `/search`, `/search/results`                                       | Search, and its results while somebody types                      | Exists                       | -          |
| `/support`, `/terms-and-conditions`, `/privacy`                    | Support and legal                                                 | Exists                       | -          |
| `/admin`                                                           | Sign-in for administrators. Reached from the foot of `/sign-in`   | Exists                       | W09        |
| `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email` | Sign in and account recovery                                      | Exists, portal function      | -          |
| `/activate`, `/activate/confirm`, `/events/place`, `/email-change` | Links from emails, account requests                               | Exists, portal function      | -          |

## 2. Never public

`/application`, `/member`, `/payment`, `/staff`, `/board`, `/measures` and everything below them, and `/admin/dashboard` with its history, page editor, content, pictures, members, applications, enquiries and page views, and `/admin/preview`: 83 pages. Each checks permission on the server, for each person and request. They stay out of the website menu, search and sitemap. Below `/api` the website added one address in W08, `/api/contact`, which only takes an enquiry and shows nothing. A3.1 added two: `/api/website-picture`, which takes a picture from the super admin, and `/api/website-picture/[id]`, which gives visitors a picture that a published page shows. `/style-guide` does not exist in production.

## 3. Conflicts

**No address of the website was in use by the portal.** These are close to each other:

| Address                           | Close to                       | Answer                                                                                       |
| --------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `/membership-directory`           | `/member`, `/staff/membership` | Different pages. This one explains, and members sign in to see the directory                 |
| `/contact`                        | `/support`                     | Contact is for everybody and has a mailbox of its own. Support is for members and the portal |
| `/faqs`                           | `/support`                     | Coaching and the chapter in one, help with the portal in the other                           |
| `/events` on the website of today | `/events` here                 | Same address, other content. Its single events have other addresses                          |

## 4. Old addresses of icfnigeria.org

Kept where possible, so that links and search results still work. The rest needs a forward when the domain changes. That belongs in the web server (`deploy/server/Caddyfile`), so the portal's settings stay as they are. Nothing is set up yet.

| Old address                                                               | Number | New address                                                                               |
| ------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| `/about/`, `/leadership/`, `/events/`, `/contact/`, `/gallery/`, `/shop/` | 6      | The same                                                                                  |
| `/faq/`                                                                   | 1      | `/faqs`                                                                                   |
| `/membership/`                                                            | 1      | `/membership-directory`                                                                   |
| `/become-a-member/`                                                       | 1      | `/#how-to-join`                                                                           |
| `/blog/` and articles directly below `/`                                  | 14     | `/news-and-articles` and `/news-and-articles/[address]`                                   |
| `/icwconference/` and four older pages about ICW                          | 5      | `/international-coaching-week`                                                            |
| `/event/...`                                                              | 5      | `/events`                                                                                 |
| `/photo-collection/...`                                                   | 2      | `/gallery/icw-2026` and `/gallery/icw-2025`                                               |
| `/product/...`                                                            | 3      | `/shop/impact-magazine-2026`, `/shop/impact-magazine-2025`, `/shop/the-world-of-coaching` |
| `/3d-flip-book/...`                                                       | 2      | Decided in W07, if the brochure is still wanted                                           |
| `/member/...`                                                             | 55     | `/membership-directory`. The personal pages end                                           |
| `/cart/`, `/checkout/`, `/blog-wpdiversion/`                              | 3      | None. Open orders need an answer first                                                    |
