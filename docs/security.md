# Security and threat model

An outline for the foundation. It is reviewed in full at playbook step P34 and is not a compliance certification.

| Threat                                     | In place                                                                                                                                                                              | Still to do                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Password and code guessing                 | 12-character minimum; three wrong passwords block an account for 15 minutes; limits per network address; failures audited                                                             | Alerts on repeated failures                                                       |
| Stolen or stale session                    | HttpOnly cookies; end after 20 idle minutes or 8 hours, with a warning; database check on every request; people can end their own sessions; removal of a role ends all                | None planned                                                                      |
| Staff account takeover                     | Each staff session needs a code; codes work once; password and code again for access changes; no remembered devices                                                                   | Passkeys resist fake sign-in pages better than codes. Consider at P34             |
| One person giving access                   | Two different officers, enforced in the database; removals reviewed by the other officer                                                                                              | Recovery if both offices are empty (D15)                                          |
| Test accounts in production                | App, worker and migration refuse to start if any `.test` address exists there; sign-in refuses them                                                                                   | None planned                                                                      |
| Reaching another person's data             | Deny-by-default permissions and one ownership check on the server. A missing record and someone else's look the same                                                                  | Use both in each new feature. File addresses follow one list                      |
| Quiet copying of data                      | One export function: permission, recent confirmation, reason and audit                                                                                                                | The other exports (P22). The unpaid list exists; its fields wait for D24          |
| Copying the member directory               | Current members only; everyone starts hidden; contact details never in lists; hourly limits; no export; hidden details removed in the database query                                  | Limits cannot stop someone who writes details down. Fields wait for D05           |
| Wrong price, or membership without payment | Prices only from fees that a second person approved; invoices frozen by the database; activation, renewal and lapsing need proof that the database checks again; every change audited | Real fees and conditions wait for D02 and D03                                     |
| Altered audit history                      | Trigger blocks changes for every database role; app role lacks the rights                                                                                                             | Off-server copy. A database administrator could still remove the trigger          |
| Script injection                           | React escaping, per-request nonce policy                                                                                                                                              | Review rich text if any is introduced                                             |
| Leaked secrets                             | Untracked settings files, log redaction, errors never print values                                                                                                                    | Host secret store and rotation                                                    |
| Flooding or probing Join                   | One answer for every address; five links an hour for each address and ten for each network; a role only after the link is used                                                        | A shared office network may reach the limit. Consider a robot check at P34        |
| False claims by applicants                 | Credentials and IDs are labelled as claims; possible duplicates flagged to Membership only                                                                                            | Membership Director reviews each document; IDs verified in P13                    |
| Unsafe uploads                             | Contents compared with the name; quarantine; scan and inspection before release; headshots redrawn; refused files erased                                                              | A real scanner before real uploads (D19). The local one finds only the test virus |
| Hostile or wrong import files              | Text only, with size and row limits; formulas refused, and made harmless in downloads; unchosen columns not copied; another person approves; rows sorted again at approval            | A real scanner (D19); retention of the holding area (D21)                         |
| Leaked file links                          | Two minutes, one session, permission checked again, sent only as a download; one answer for every refusal; every opening audited                                                      | Storage that encrypts files, with no public access (D19)                          |
| Forged or repeated payment notices         | Payments do not exist                                                                                                                                                                 | Signature and amount checks, one posting per transaction (P18)                    |
| Wrong environment                          | Startup refuses unsafe settings; seeding refuses staging and production                                                                                                               | Separate provider accounts                                                        |
| Public website compromised                 | Separate application and database; the site only links to the portal                                                                                                                  | Separate accounts; agree who patches the website (D17)                            |
| Forged email in ICF Nigeria's name         | None yet                                                                                                                                                                              | The domain has no DMARC record. Add one with the email work (D18)                 |
| Vulnerable packages                        | Lockfile; CI fails on moderate or higher advisories                                                                                                                                   | Scheduled updates                                                                 |

## Trust boundaries

1. **Browser to app:** nothing from the browser is trusted, including prices, roles and payment results.
2. **Provider to webhook:** verified by signature, then confirmed by asking the provider.
3. **App to database:** the app role cannot change tables, edit audit history or delete roles.
4. **Operator to production:** named accounts with two-step verification. The migration login is used only to migrate.
5. **Imported files:** treated as hostile until checked, held apart, then approved by a person.

## Things to know

- Queued messages hold no address, words or link. A reset link exists from the moment of sending until it is used or expires.
- A link to confirm a new email is stored only as a fingerprint. Opening it changes nothing until a person presses the button.
- Whoever controls a member's mailbox can reset that member's password. A lost email therefore needs two people from Membership, and the old
  address is warned.
- Locally, emails with working links are saved as files in `.data/email`. Staging and production refuse that setting.
- `package.json` overrides an old `esbuild` nested inside `drizzle-kit` that had a security advisory. Remove the
  override when `drizzle-kit` drops it.
- ICF Nigeria's privacy lead must confirm lawful purposes, retention, hosting location and data rights handling under
  the Nigeria Data Protection Act 2023 before real data is used.
