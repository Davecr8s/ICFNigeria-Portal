# Data dictionary

Describes every table that exists today. A unit test fails if a table or column is missing from this page.
Times are UTC. **P** marks personal data and **S** marks secrets; neither may be logged or exported by default.

## Accounts and access

### `user`

One sign-in account per person. A membership record will be separate and linked to it.

| Column                     | Meaning                                                             |
| -------------------------- | ------------------------------------------------------------------- |
| `id`                       | Internal key, never shown as a Chapter ID                           |
| `name`, `email`            | **P** Name and sign-in address. Email is unique, ignoring capitals  |
| `email_verified`           | The person proved control of the address. Required to sign in       |
| `image`                    | **P** Not used yet                                                  |
| `two_factor_enabled`       | Two-step verification is active. Required for staff and Board roles |
| `created_at`, `updated_at` | Record times                                                        |

### `session`

One row per signed-in browser. Deleting it signs that browser out on its next request.

| Column                     | Meaning                                                           |
| -------------------------- | ----------------------------------------------------------------- |
| `id`, `user_id`            | Keys                                                              |
| `token`                    | **S** Session secret                                              |
| `expires_at`               | End of the session, 12 hours after sign-in unless extended by use |
| `ip_address`, `user_agent` | **P** Where the session began                                     |
| `created_at`, `updated_at` | Record times                                                      |

### `account`

How a person signs in. Only email and password is enabled.

| Column                                                                                                      | Meaning                                                              |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `id`, `user_id`                                                                                             | Keys                                                                 |
| `account_id`, `provider_id`                                                                                 | Identifier within the sign-in method, and the method (`credential`)  |
| `password`                                                                                                  | **S** Password hash                                                  |
| `access_token`, `refresh_token`, `id_token`, `access_token_expires_at`, `refresh_token_expires_at`, `scope` | **S** Required by the sign-in library for external providers. Unused |
| `created_at`, `updated_at`                                                                                  | Record times                                                         |

### `verification`

Short-lived codes for email confirmation and password reset.

| Column                      | Meaning                     |
| --------------------------- | --------------------------- |
| `id`, `identifier`, `value` | **S** Key, purpose and code |
| `expires_at`                | When the code stops working |
| `created_at`, `updated_at`  | Record times                |

### `two_factor`

| Column                                      | Meaning                                 |
| ------------------------------------------- | --------------------------------------- |
| `id`, `user_id`                             | Keys                                    |
| `secret`, `backup_codes`                    | **S** Encrypted by the sign-in library  |
| `verified`                                  | Setup was completed with a correct code |
| `failed_verification_count`, `locked_until` | Protection against guessing             |

### `rate_limit`

| Column                  | Meaning                                                                     |
| ----------------------- | --------------------------------------------------------------------------- |
| `id`, `key`             | **P** Key made from the client address and path                             |
| `count`, `last_request` | Requests in the current window, and the last one in milliseconds since 1970 |

### `role_assignment`

Role history. A role is ended by filling in the revocation, never by deleting the row.

| Column                                      | Meaning                                                  |
| ------------------------------------------- | -------------------------------------------------------- |
| `id`, `user_id`                             | Keys                                                     |
| `role`                                      | One of the 12 roles in the [role matrix](role-matrix.md) |
| `starts_at`, `ends_at`                      | Period in force. No end means until revoked              |
| `granted_by`, `grant_reason`                | Who approved it and why                                  |
| `revoked_at`, `revoked_by`, `revoke_reason` | When, who and why. A reason is compulsory                |
| `created_at`                                | Record time                                              |

A person can hold a given role only once at a time.

## Audit

### `audit_event`

Append-only. The database refuses changes and deletion.

| Column                     | Meaning                                                         |
| -------------------------- | --------------------------------------------------------------- |
| `id`, `occurred_at`        | Sequence and time                                               |
| `actor_id`                 | Account that acted. Empty when the system acted                 |
| `action`                   | Dotted past-tense name. Today only `session.created` is written |
| `target_type`, `target_id` | What was affected                                               |
| `reason`                   | Required by the business rule for decisions                     |
| `metadata`                 | IDs, statuses and counts only                                   |

## Background jobs

Tables in the `pgboss` schema belong to the job library and are not described here. The only queue is `email.send`, whose
payload is **P** and **S** (`to`, `subject`, `text`, which may hold a one-time link). Payloads are kept for at most three days
if unsent and one day once finished. Failures move to `email.send.failed`.

## Planned records

From proposal §8. Fields will be defined in step P07, after the related decisions.

| Group      | Records                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------- |
| Identity   | Member with permanent Chapter ID, optional Global ID, profile, credentials, status history    |
| Membership | Application, evidence, review, membership term, Global report import                          |
| Finance    | Fee schedule version, invoice, payment, allocation, receipt, settlement, adjustment, approval |
| Education  | Event, registration, attendance, eligibility decision, certificate                            |
| Governance | Minutes version, decision, handover                                                           |

The authoritative source for Global status is ICF Global's report. The portal is authoritative for Chapter membership,
invoices, allocations and approvals. The bank and gateway are authoritative for whether money moved.
