# 43. How people join, and how an existing member gets an account

Status: accepted by the product lead with the P30-A plan. ICF Nigeria has not approved the rules it touches (D03, D05, D07)
Date: 27 December 2026

## Context

P30-A corrects the way from the first page to an approved application. Most of it existed already. What was missing: a visible way in, a name at the start, progress in the form, an answer to "has anyone looked at it?", and a way for an existing member to ask for an account.

## Decision

- **The password comes after the emailed link**, not on the first form. Nobody can then set a password for an address that is not theirs, and an address that is known gets the same answer as any other.
- **The form has five steps** with the same questions as before, because the list of fields is undecided (D05). A draft saved before the change still counts.
- **"Under review" is worked out**, not stored: somebody looks after the application, or a document has a finding. The applicant is not told who.
- **Application, billing and chapter membership stand apart** on the applicant's page. An approval is not a payment, and an invoice is not a membership.
- **An existing member asks, and Membership answers.** The request is confirmed with an emailed link and then waits in a queue. The portal shows records that share a Chapter ID, ICF Global ID, email or name, as a reason to look. It never connects a person to a record by itself.
- The answer is the invitation that existed before (decision 15). An address without a password gets it from the Director. An address that already signs in still needs a second person.
- The public page never says whether an address or a record is known. Only the owner of the mailbox learns that an account exists.
- Requests are open only while invitations are. On a server both stay closed until the totals of the move are signed (decision 40).
- **An exemption does not activate a new member.** The brief allowed it. Who is exempt and what that means are not decided (D03, D07).

## Consequences

- One new table, `activation_request`, with its own rules in the database: migration 0028.
- Membership compares by hand. That takes time, and a wrong invitation is still possible, so the person confirms the record as before.
- Whoever types a wrong address gets no error, only the advice to check their email.
