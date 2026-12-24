# Membership

Applications, eligibility review, Global report imports, membership terms and renewals. Applying and reviewing exist: see
[decision 12](../../../docs/decisions/0012-membership-application.md) and [decision 13](../../../docs/decisions/0013-application-review.md).

- `fields.ts`: the draft field list and its rules (D05)
- `applications.ts`: what the applicant does
- `review.ts`: the list, findings, requests and decisions, and the totals for the Board
- `matches.ts`: possible duplicates

**Playbook steps:** P10–P12, P16

Other code imports this module only through `index.ts`.
