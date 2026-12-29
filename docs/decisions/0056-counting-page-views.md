# 56. Counting page views without following anybody

Status: accepted by the product lead for development on this computer (dashboard step A5). It opens on no server until the privacy lead has approved it (D21)
Date: 29 December 2026

## Context

ICF Nigeria wants to know which pages of the website are read. The usual services set cookies, follow people over many websites and send what they learn to another company. The portal had no analytics, and its draft of the privacy policy said so.

## Decision

- **The portal counts by itself.** No outside company and no new package.
- **One total for each day, page, kind of device and kind of source.** Nothing else is stored: no time, name, network address, browser, or number that belongs to a visitor. The table has no column for it.
- **Views, not people.** Telling people apart would mean recognising them.
- **The browser turns the place that somebody came from into one word:** search engine, social network, another website, directly, or this website. The address itself never leaves the browser.
- **No cookie is used,** and nothing is kept in the browser. The page asks the browser to send none. The engine of Safari sends the sign-in cookie of a signed-in person all the same, so the server never reads it, and a test watches that.
- **Only public pages.** Pages for signing in, joining an account to an email link, ordering and searching are not counted, and nothing behind the sign-in is.
- **What the browser sends is not believed.** The page must exist on the website now. Known robots are left out. One network can send 120 views in a minute; its address is held in memory for that and written nowhere. The answer never says whether a view was counted, and another website is refused.
- **One new permission, `page_view_totals:view`,** for the super admin, and one setting, `PAGE_VIEWS_MODE`, which staging and production refuse to open. While it is closed, pages do not even send anything.
- **Days before counting began show as "not counted", not as nought,** and a comparison appears only when both periods were counted in full.

## Rejected

- **An outside service,** also one without cookies. It would be one more company to approve, name and trust.
- **A daily code made from address and browser** to estimate the number of people. It is still personal data for that day.
- **Counting on the server when a page is asked for.** Robots and pages that a browser fetches ahead would count as readers.

## Consequences

- Visitors without scripts, and those whose browser blocks such requests, are not counted. Somebody who sends false views on purpose can raise a number a little. The totals show a direction and are no proof.
- WhatsApp and most email programs do not say that they sent somebody. Such visits count as "Directly".
- The super admin's own visits count too.
- A total cannot be deleted. The privacy lead settles for how long they are kept, and whether reading the kind of device in the browser needs consent under GAID art. 19.
