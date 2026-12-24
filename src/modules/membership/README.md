# Membership

Applications, eligibility review, Global report imports, membership terms and renewals. Applying, reviewing and importing exist: see
[decision 12](../../../docs/decisions/0012-membership-application.md), [decision 13](../../../docs/decisions/0013-application-review.md) and
[decision 14](../../../docs/decisions/0014-imports.md).

- `fields.ts`: the draft field list and its rules (D05)
- `applications.ts`: what the applicant does
- `review.ts`: the list, findings, requests and decisions, and the totals for the Board
- `matches.ts`: possible duplicates
- `imports.ts`: the steps of an import, from file to approval and log
- `import-rows.ts`: how each row is sorted. No database, so every rule has a unit test
- `csv.ts`: reads and writes CSV safely

**Playbook steps:** P10–P12, P16

Other code imports this module only through `index.ts`.
