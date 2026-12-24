# Security and threat model

An outline for the foundation. It is reviewed in full at playbook step P34 and is not a compliance certification.

| Threat                             | In place                                                                  | Still to do                                                              |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Password guessing                  | 12-character minimum, database-backed rate limits                         | Alerts on repeated failures; audit of failed sign-ins                    |
| Stolen or stale session            | HttpOnly cookies, 12-hour expiry, database check on every request         | Staff screen for revoking sessions (P08)                                 |
| Staff account takeover             | Staff and Board roles are refused without two-step verification           | Setup and code-entry screens, fresh sign-in for sensitive actions (P08)  |
| Reaching another role's data       | Deny-by-default permissions checked on the server                         | Record ownership checks as each feature is built                         |
| Altered audit history              | Trigger blocks changes for every database role; app role lacks the rights | Off-server copy. A database administrator could still remove the trigger |
| Script injection                   | React escaping, per-request nonce policy                                  | Review rich text if any is introduced                                    |
| Leaked secrets                     | Untracked settings files, log redaction, errors never print values        | Host secret store and rotation                                           |
| Unsafe uploads                     | Uploads do not exist; storage keys are validated                          | Type checks, scanning, per-file access (P09)                             |
| Forged or repeated payment notices | Payments do not exist                                                     | Signature and amount checks, one posting per transaction (P18)           |
| Wrong environment                  | Startup refuses unsafe settings; seeding refuses staging and production   | Separate provider accounts                                               |
| Public website compromised         | Separate application and database; the site only links to the portal      | Separate accounts; agree who patches the website (D17)                   |
| Forged email in ICF Nigeria's name | None yet                                                                  | The domain has no DMARC record. Add one with the email work (D18)        |
| Vulnerable packages                | Lockfile; CI fails on moderate or higher advisories                       | Scheduled updates                                                        |

## Trust boundaries

1. **Browser to app:** nothing from the browser is trusted, including prices, roles and payment results.
2. **Provider to webhook:** verified by signature, then confirmed by asking the provider.
3. **App to database:** the app role cannot change tables, edit audit history or delete roles.
4. **Operator to production:** named accounts with two-step verification. The migration login is used only to migrate.
5. **Imported files:** treated as hostile until checked, held apart, then approved by a person.

## Things to know

- Queued emails, including password reset links, sit in the database for up to three days if they cannot be sent, and
  one day after completion. Reset links themselves expire sooner.
- `package.json` overrides an old `esbuild` nested inside `drizzle-kit` that had a security advisory. Remove the
  override when `drizzle-kit` drops it.
- ICF Nigeria's privacy lead must confirm lawful purposes, retention, hosting location and data rights handling under
  the Nigeria Data Protection Act 2023 before real data is used.
