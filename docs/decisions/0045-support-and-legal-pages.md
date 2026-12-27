# 45. Support, the terms, the privacy policy and the look of the sign-in page

Status: accepted by the product lead with the brief of step P30-B. **ICF Nigeria has approved neither the terms nor the privacy policy.** It has not named a support address (D20) or a privacy lead (D21)
Date: 27 December 2026

## Context

The footer said that Support and Privacy were not available. The proposal names support arrangements (§12) and a privacy notice (§9), but no terms, no help pages and no form. The brief adds these.

## Decision

- **Three public pages in the portal:** `/support`, `/terms-and-conditions` and `/privacy`. Every footer leads to them. The setting `SUPPORT_URL` is gone. `PRIVACY_URL` stays: it names the approved notice for the application form, and can be the address of our own page once that is approved.
- **Draft legal words are marked as drafts, and production does not show them.** There the page says "Not published yet". The drafts describe what the portal does. Each open policy is marked "To be decided" with its decision number.
- **To publish:** ICF Nigeria approves the exact words in writing. Then `approvals` in `src/app/legal.ts` gets the name, day and version. That is a change of the code, with a review.
- **A question from the Support page goes by email to one address, `SUPPORT_EMAIL`.** Without that address, or without email, the page says that the form is not open. It never says that something was sent when it was not.
- **The portal keeps the words only until the email has gone.** Then it erases the name, address, subject and message. The number, the day and the category stay. The audit history holds the category only.
- **Nothing is sent to the address that was typed.** It could belong to somebody else, and the form would become a way to send them email.
- **Against spam:** requests only from our own pages, five an hour for each network and each address, and a hidden field that only programs fill in.
- **The sign-in page** has two halves: the approved photograph under a shade of exactly 70 percent, and the panel for new people on dark grey, `#24272B`. The heading is "Welcome back". A password can be shown before it is sent.

## Rejected

- **A page where staff answer questions in the portal.** It needs a new permission (D15) and a rule for how long questions are kept (D21).
- **A question from outside, such as a picture puzzle, against programs.** It would send visitors to another company, and it shuts some people out.
- **Showing the drafts in production with a warning.** People could still take them for the rules of ICF Nigeria.

## Consequences

- Nobody can count open questions in the portal yet (OPS-10). Support works from its mailbox.
- How long the mailbox keeps questions, and who reads it, is for ICF Nigeria.
- When something new is stored about people, `src/app/privacy/words.ts` and `docs/privacy.md` change with it.
- The table is new, and an older version of the portal works beside it.
