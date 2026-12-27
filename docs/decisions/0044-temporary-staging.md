# 44. A temporary staging copy in the developer's account

Status: accepted by the product lead with step S1 of the staging plan. **Nothing was bought, opened or deployed.** ICF Nigeria has not decided D17 (host) or D18 (email service)
Date: 27 December 2026

## Context

The owners must try the portal before they can accept it. That needs a server and an email service, and both wait for ICF Nigeria. Without email nobody can sign in on a server at all. The code also refused nearly every feature there, because the rules are drafts.

## Decision

- **Staging may run in the account of the developer's company** until ICF Nigeria has chosen its host. This is an exception to "after D17". It holds invented data only, and is built again in ICF Nigeria's own account later. Production still waits for D17.
- **Email on staging goes through Resend.** It takes a key with each message and does not send the same one twice within 24 hours. Our own attempts end after about six hours. We call its address directly, so there is no new package. Production refuses this setting until D18.
- **Only named testers get an email from staging**, 25 at most. The list is checked when a message is prepared and again at the last door before the service. Anybody else gets nothing, and the page answers as always.
- **One password stands before every page and address of staging**, and the portal does not start there without one. Only `/api/health` stays open. The scripts and styles are left out, because they hold nothing private.
- **Every page of staging says that it is a practice copy** and that its rules are drafts.
- **Draft features may be opened on staging**, behind these protections. Production refuses each of them as before, until its decision is made.
- **What needs files stays shut on staging too** until storage and scanning are chosen (D19): imports, earlier records, bank files, payouts, attendance, who qualifies, certificates and minutes.
- The files for one server are in `deploy/server`: Caddy in front, two programs that start again by themselves, a backup each night and a look every five minutes.

## Rejected

- **A password only in the server in front.** It works, but nothing here could test it, and a mistake in one file would open the copy to everybody.
- **A setting for another address of the email service**, to try it with a pretend one. It would be a way to send every message, with its links, somewhere else.
- **Sending each staging email to one mailbox.** Testers could not follow their own links.

## Consequences

- **Nobody can pay on staging.** There is no provider (D09), and bank files need storage (D19). So an approved application stops at the invoice, and no membership becomes active there. Renewals need an active member too.
- **Resend keeps the text of each message, with its link, for 30 days in the United States** ([its own page](https://resend.com/security/gdpr)). That is acceptable for a few testers who agreed. For members it is a question for D18 and D21.
- The free plan sends 100 emails a day and 3,000 a month (read on 27 December 2026).
- A message that failed for good and is sent again by hand after more than 24 hours could arrive twice, if the first one had arrived after all.
- Every request now passes through `src/proxy.ts`, also in production, where it asks for nothing. The framework cuts a request there at a limit, so the limit is set above our largest file.
- The behaviour of Resend was tried against a pretend service, built from its description. The real one must be tried first thing on staging.
