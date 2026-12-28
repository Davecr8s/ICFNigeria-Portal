# 48. The global footer and the sign-in for administrators

Status: accepted by the product lead with the plan of step W09
Date: 28 December 2026

## Context

Step W09 asks for one footer on all pages, a separate way in for administrators, and a first page called "Administrator Control Dashboard". The dashboard should later hold the editing of the website, members, enquiries and orders.

## Decision

- **Two footers, one colour.** `GlobalFooter` stands on the pages of the website. `SmallFooter` stands where somebody signs in, joins, activates, recovers an account, finishes a request from an email, or looks at the cart. Both, and the footer of the portal, use the colour `graphite`.
- **A frame chooses the footer**, not the page. The cart moved to a route group of its own, `(checkout)`, because a frame cannot know the address of the page. Its address stays `/shop/cart`.
- **`/admin` is the sign-in that already exists**, with other words and an eye beside the password. There is no second account system: same limits, same two-step code, same history.
- **The dashboard needs `system_workspace:view`**, which only the super admin holds. No new permission was added. The page checks it on the server on every request, and leads only to what works today.
- **`npm run admin:setup` makes the first super admin on a computer for development.** The person types the address and the password. Neither is in the code, in Git or in the terminal's history, and the password is stored only as a hash. On staging and production the command refuses. There the President and the Secretary give the role, as before.

## Rejected

- **An account written in the code or in a settings file.** Anybody with a copy of the project could use it.
- **Leaving out two-step verification for the super admin.** This account reaches more than any other.

## Consequences

- Editing the website from the dashboard needs new tables and access for editors. That goes against [record 46](0046-public-website.md) and needs its own record and approval first.
- Somebody whose session ends on the dashboard arrives at the usual sign-in page. "ICF Admin" at its foot leads back.
