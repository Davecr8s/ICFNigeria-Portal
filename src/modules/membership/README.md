# Membership

Applications, eligibility review, Global report imports, membership terms and renewals. Only the application exists: starting,
sending, following and withdrawing it, and Membership's read-only waiting list. See [decision 12](../../../docs/decisions/0012-membership-application.md).

- `fields.ts`: the draft field list and its rules (D05)
- `applications.ts`: commands and queries
- `matches.ts`: possible duplicates

**Playbook steps:** P10–P12, P16

Other code imports this module only through `index.ts`.
