# Membership

Applications, eligibility review, Global report imports, membership terms and renewals. Applying, reviewing and importing exist: see
[decision 12](../../../docs/decisions/0012-membership-application.md), [decision 13](../../../docs/decisions/0013-application-review.md) and
[decision 14](../../../docs/decisions/0014-imports.md). Records from before the portal: [decision 25](../../../docs/decisions/0025-earlier-records.md).

- `fields.ts`: the draft field list and its rules (D05)
- `applications.ts`: what the applicant does
- `review.ts`: the list, findings, requests and decisions, and the totals for the Board
- `stand-in.ts`: what the super admin sees, and approving while the Membership Director is away, see
  [decision 54](../../../docs/decisions/0054-approving-for-an-absent-director.md)
- `matches.ts`: possible duplicates
- `imports.ts`: the steps of an import, from file to approval and log
- `import-rows.ts`: how each row is sorted. No database, so every rule has a unit test
- `earlier-rows.ts`: how rows of money and old forms are read and sorted. No database
- `earlier.ts`: totals by year, the comparison with what the source states, and the January register

**Playbook steps:** P10–P12, P16, P23

Other code imports this module only through `index.ts`.
