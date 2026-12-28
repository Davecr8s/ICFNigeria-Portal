# Portal preservation policy

In force from 27 December 2026 for every step of the public website, W01 to W10. Set by the product lead in step W00.
**It wins over any instruction in W01 to W10 that conflicts with it.** `AGENTS.md` still applies.

One application, two experiences:

- **Public website:** for every visitor.
- **Membership and Operations Portal:** opens by sign-in, application, membership and role, exactly as before.

## 1. What stays as it is

Do not change, replace, rebuild, restructure or remove any of these:

| Area         | Protected                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Access       | Sign-in, password recovery, roles, permissions, security controls                                                                     |
| Membership   | Registration, account activation, application form, Director approval, verification, Chapter ID, ICF Global checks, renewal           |
| Money        | Fees, payments, Paystack, payment notices, reconciliation, invoices, receipts                                                         |
| Workspaces   | Member, directorate, administration and Board pages, and Education administration                                                     |
| Events       | Zoom, attendance, certificates                                                                                                        |
| Organisation | Governance, handover, notifications, emails                                                                                           |
| Data         | Database, relationships, business rules                                                                                               |
| Records      | Steps P00 to P40, P30-A, P30-B and S1, done or planned, with their papers and trackers. Add to a log or a list. Do not rewrite either |

## 2. What W01 to W10 may do

Public layout, menu, homepage, information pages, search, news, gallery, partners, contact, search engine details, screen sizes and footer. **Nothing new in the portal.**

## 3. How the two stay apart

- Website pages go in `src/app/(website)`, with their own layout. Website components and content files go in `src/website`.
- The website may use the colours, fonts and components of `src/ui`. It does not change them.
- Website styles stay inside the website layout. `globals.css` and `src/ui/theme.css` do not change.
- The website reads no portal data, except the list of public events that `/events` shows to everybody (product lead, 27 December 2026). Its search covers that list and website content only. Nothing private goes into a page, a search result, page details or a public address.
- The website links to `/join`, `/sign-in`, `/events`, `/support`, `/terms-and-conditions` and `/privacy`. It does not copy what they do.
- `/#how-to-join` keeps working. The homepage is the only existing page that may be restructured.

## 4. Data and content

- No database change, reset, seed or deletion, and no new data model.
- No new table or content management system without a written need and a separate approval.
- Content comes from approved sources or from files in the project. Nothing is invented: no history, names, figures, partners, news, testimonials or contact details.

## 5. When a website step needs the portal to change

Stop that change. Write down what must change, why, which function it could affect, whether there is a separate way, and the risks. Wait for the product lead's explicit approval. Go on with work that does not depend on it.

## 6. Check after every step

The portal before the website is the local Git tag `portal-baseline-w00` (commit `044eeda`). Commit or stage the step first, because Git leaves out new files otherwise.

```bash
# 1. Must print nothing, except changes that were approved by name in the tracker.
git diff --stat portal-baseline-w00 -- src db scripts deploy next.config.ts package.json package-lock.json .env.example ':!src/app/(website)' ':!src/website' ':!src/app/page.tsx' ':!src/app/hero-photos.tsx'

# 2. Tests of the portal. Any change here is explained in the tracker, one by one.
git diff --stat portal-baseline-w00 -- tests
```

Then run the checks of `AGENTS.md` and compare them with the [baseline](website/w00-audit.md). State what ran, what it returned and which files changed. "Preserved" may be written only beside that evidence.

A test of the portal is never weakened, skipped or deleted. A test of the old homepage may follow the new homepage, if it checks at least as much.

## 7. Release

Nothing goes to production in W01 to W10. The website and the portal are one application, so publishing the website is a production deployment, with the approvals in `AGENTS.md`.
