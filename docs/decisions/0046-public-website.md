# 46. A public website beside the portal, in the same application

Status: accepted by the product lead for development on this computer (step W00). **The Board has not yet confirmed that it is in scope**
Date: 27 December 2026

## Context

The product lead asked for a public website, in steps W01 to W10, as an extension of this application. The technical proposal does not include it. It does not assume a redesign of the public website (§3), and says that editorial publishing needs its own study (§12). The website of today is WordPress with a shop, on Hostinger ([record 5](0005-hosting.md)).

## Decision

- The website is built in this application, apart from the portal: own folders, own layout, own content files. The [preservation policy](../portal-preservation-policy.md) says what may not change.
- Work happens on the local branch `public-website`. `main` and the tag `portal-baseline-w00` keep the portal as it was.
- The steps are followed in [their own tracker](../website-progress-tracker.md). The requirement numbers of the proposal do not change.
- No content management system and no new table. News, gallery and partners start as files in the project. (One table came with [record 47](0047-website-pages-and-enquiries.md). [Record 50](0050-editing-the-pages.md) ends this rule.)

## Rejected

- **A separate application.** It would keep the two further apart, but needs a second server, a second release and a copy of the design. The product lead asked for one application.
- **Building on `main`.** A fix of the portal could then not be released without half a website.

## Consequences

- Somebody with access to the code must publish each news item, until a system for editors is approved.
- Website and portal are released together. A fault in one can delay the other.
- Before the new website replaces the old one, ICF Nigeria decides about the domain, the old addresses, the shop and the old content (D17).
- Release 1A and 1B do not wait for the website, and their acceptance does not cover it.
