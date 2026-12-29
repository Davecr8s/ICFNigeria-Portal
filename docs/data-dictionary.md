# Data dictionary

Describes every table that exists today. A unit test fails if a table or column is missing from this page.
Times are UTC. **P** marks personal data and **S** marks secrets; neither may be logged or exported by default.

## Accounts and access

### `user`

One sign-in account per person. The membership record is separate and linked to it.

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

| Column                     | Meaning                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `id`, `user_id`            | Keys                                                                                          |
| `token`                    | **S** Session secret                                                                          |
| `expires_at`               | End of the session: 20 minutes after the last activity, never more than 8 hours after sign-in |
| `ip_address`, `user_agent` | **P** Where the session began                                                                 |
| `mfa_verified_at`          | A correct code was entered in this browser. Staff and Board roles need it                     |
| `reauthenticated_at`       | When this browser last confirmed the person. Lasts 10 minutes for sensitive decisions         |
| `created_at`, `updated_at` | Record times                                                                                  |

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

| Column                      | Meaning                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `id`, `identifier`, `value` | **S** Key, purpose and code. A link to choose a password is stored as a fingerprint |
| `expires_at`                | When the code stops working                                                         |
| `created_at`, `updated_at`  | Record times                                                                        |

### `two_factor`

| Column                                      | Meaning                                                  |
| ------------------------------------------- | -------------------------------------------------------- |
| `id`, `user_id`                             | Keys                                                     |
| `secret`, `backup_codes`                    | **S** Encrypted by the sign-in library                   |
| `verified`                                  | Setup was completed with a correct code                  |
| `failed_verification_count`, `locked_until` | The library's own protection against guessing at sign-in |

### `rate_limit`

Limits per network address, and per account. For an account, the key is a one-way code, not the email address.

| Column                  | Meaning                                                                     |
| ----------------------- | --------------------------------------------------------------------------- |
| `id`, `key`             | **P** Key made from the client address and path                             |
| `count`, `last_request` | Requests in the current window, and the last one in milliseconds since 1970 |

### `environment_mark`

One row: the environment that this database belongs to. The first migration writes it. The database refuses any change, and the portal refuses a database of another environment. Serves OPS-01. See [decision 39](decisions/0039-environments-backups-and-alerts.md).

| Column      | Meaning                                          |
| ----------- | ------------------------------------------------ |
| `only`      | Always true, so that there can be only one row   |
| `name`      | `development`, `test`, `staging` or `production` |
| `marked_at` | Record time                                      |

### `role_assignment`

Role history. A role is ended by filling in the revocation. The database refuses deletion and any other change.

| Column                                       | Meaning                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `id`, `user_id`                              | Keys                                                                                                                |
| `role`                                       | One of the 12 roles in the [role matrix](role-matrix.md)                                                            |
| `starts_at`, `ends_at`                       | Period in force. No end means until revoked                                                                         |
| `granted_by`, `grant_reason`                 | Who approved it and why                                                                                             |
| `revoked_at`, `revoked_by`, `revoke_reason`  | When, who and why. A reason is compulsory                                                                           |
| `removal_reviewed_at`, `removal_reviewed_by` | The other officer, or the super admin for an officer's removal, looked at it. Not the remover or the person removed |
| `created_at`                                 | Record time                                                                                                         |

A person can hold a given role only once at a time.

### `access_request`

A request to give a role, or to reset lost two-step verification. It cannot be changed or deleted, and is applied once, only after
its approval is complete. Serves GOV-05, SEC-02.

| Column                         | Meaning                                                  |
| ------------------------------ | -------------------------------------------------------- |
| `id`, `approval_request_id`    | Key, and the approval it waits for                       |
| `action`                       | grant_role or reset_two_step                             |
| `requested_as`                 | The office of the person asking: president or secretary  |
| `target_user_id`               | The account, once there is one                           |
| `target_name`, `target_email`  | **P** Who the access is for                              |
| `role`, `starts_at`, `ends_at` | The role and its period. Empty start means from approval |
| `created_at`, `applied_at`     | When asked, and when it took effect                      |
| `role_assignment_id`           | The role that resulted                                   |

### `delegation`

One person acts for another, for one action and a fixed time. **Not in use:** nothing may be delegated until D15 is answered.
It never counts if the giver no longer holds the permission. Serves SEC-02.

| Column                                   | Meaning                                            |
| ---------------------------------------- | -------------------------------------------------- |
| `id`                                     | Key                                                |
| `from_user_id`, `to_user_id`             | Who gives and who receives. Never the same person  |
| `permission`                             | The one action                                     |
| `starts_at`, `ends_at`                   | Period. The end is compulsory                      |
| `reason`, `approved_by`                  | Why, and who approved. Not the person receiving it |
| `created_at`, `revoked_at`, `revoked_by` | Record time, and an early end                      |

### `role_handover`

One office passes from one person to the next, or an empty office is filled (a recovery). Two people agree first. On its day the old role
ends and the new one starts in one step. Nothing in it can be changed or deleted. Serves GOV-06. See [decision 35](decisions/0035-leadership-handover.md).

| Column                                          | Meaning                                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| `id`, `approval_request_id`                     | Key, and the approval it waits for                                           |
| `kind`                                          | handover, or recovery when nobody leaves                                     |
| `requested_as`                                  | The office of the person asking: president, membership_director or secretary |
| `role`                                          | The role that passes on                                                      |
| `outgoing_user_id`, `outgoing_assignment_id`    | Who leaves, and the exact period of office that ends. Empty for a recovery   |
| `incoming_user_id`                              | The account of the new person, once there is one                             |
| `incoming_name`, `incoming_email`               | **P** Who comes in. Never the address of the person who leaves               |
| `effective_at`                                  | The start of the agreed day in Lagos. Empty means on approval                |
| `evidence`, `evidence_file_id`                  | Where the approval is written down, and a private file of it if there is one |
| `created_at`, `applied_at`                      | When asked, and when it took effect                                          |
| `role_assignment_id`                            | The new period of office                                                     |
| `cancelled_at`, `cancelled_by`, `cancel_reason` | Stopped after approval and before its day                                    |

### `handover_case`

Append-only. What happened to each open case of the person who left. Serves GOV-06.

| Column              | Meaning                                                                |
| ------------------- | ---------------------------------------------------------------------- |
| `id`, `handover_id` | Keys                                                                   |
| `kind`, `record_id` | application, privacy_request, bank_transfer or decision, and which one |
| `reference`         | The number of the application or decision. Empty for the others        |
| `outcome`           | moved, or left because the case is about the new person                |
| `created_at`        | When it happened                                                       |

### `support_access`

The super admin may read a few facts of one member record for a short time, after somebody else agreed. Every view is an audit event. Serves
GOV-06, SEC-02.

| Column                      | Meaning                                                     |
| --------------------------- | ----------------------------------------------------------- |
| `id`, `approval_request_id` | Key, and the approval it waits for                          |
| `requested_by`              | Who may read. Nobody else can use it                        |
| `member_id`                 | The one record                                              |
| `minutes`                   | How long it lasts, 120 at most                              |
| `created_at`                | When asked                                                  |
| `starts_at`, `ends_at`      | The time that runs from the approval. Cannot be made longer |
| `ended_at`, `ended_by`      | An early end                                                |

## Audit

### `audit_event`

Append-only. The database refuses changes and deletion.

| Column                     | Meaning                                         |
| -------------------------- | ----------------------------------------------- |
| `id`, `occurred_at`        | Sequence and time                               |
| `actor_id`                 | Account that acted. Empty when the system acted |
| `action`                   | Dotted past-tense name. See the list below      |
| `target_type`, `target_id` | What was affected                               |
| `reason`                   | Required by the business rule for decisions     |
| `metadata`                 | IDs, statuses and counts only                   |

| Events                                                                                                                                                                                                         | Seen by          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `session.created`, `session.ended`, `sign_in.failed`, `email.confirmed`, `password.reset`, `password.changed`, `identity.confirmed`, `two_step.*`, `job.retried`, `access.refused`                             | President and IT |
| `role.*`, `access_request.*`, `access.viewed`, `audit.viewed`, `file.*`, `export.created`, `sample_data.created`, `handover.*`, `support_access.*`, `secret.changed`, `notice.*`, `resource.*`, and all others | President        |

An unknown email address is recorded as "unknown", never as typed. Repeated refusals of one page are recorded once a minute.

## Background jobs

Tables in the `pgboss` schema belong to the job library and are not described here. Every payload is one internal ID.

| Queue                      | Payload           | Purpose                                                                        |
| -------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| `message.send`             | `notificationId`  | Send one message by email                                                      |
| `file.check`, `file.erase` | `fileId`          | Check a quarantined file. Erase a removed one                                  |
| `import.run`               | An ID             | Checks an import. Safe to repeat                                               |
| `document.create`          | A certificate ID  | Makes its PDF (P29)                                                            |
| `email.send`               | **P**, **S** text | Emails queued before P09. Finished by the worker, never added to. Remove later |

Unsent jobs are kept for 14 days and finished ones for a day. After the last attempt a job moves to `<queue>.failed` and stays 90 days
(3 for `email.send`). Only our own short code is kept as the reason, never the provider's words.

## Shared records

### `stored_file`

Details of a private file. The file itself lives in private storage. A file is checked once, and the row is never deleted. Serves SEC-07.

| Column                                              | Meaning                                                                           |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| `id`, `storage_key`                                 | Key, and the unique place in storage                                              |
| `kind`                                              | One of the seventeen kinds. Empty for rows made before P09, which nobody can open |
| `original_name`                                     | **P** Name when uploaded                                                          |
| `content_type`, `byte_size`, `sha256`               | Type, size and fingerprint                                                        |
| `scan_status`                                       | pending, clean or rejected                                                        |
| `uploaded_by`, `created_at`                         | Who and when                                                                      |
| `checked_at`, `refusal`                             | When it was checked, and why it was refused                                       |
| `released_type`, `released_size`, `released_sha256` | The file people can open. A redrawn headshot differs from the upload              |
| `removed_at`, `remove_reason`                       | The file was refused, or removed for a reason given. This row stays               |

### `notification`

One row per intended message, so none is sent twice. The job queue delivers it. Serves OPS-05, MEM-12.

| Column                                                         | Meaning                                                                                                                                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `dedupe_key`                                             | Key, and a unique name for the message, such as one reminder for one person and day                                                                                  |
| `kind`, `target_type`, `target_id`                             | What it is about                                                                                                                                                     |
| `recipient_user_id`, `recipient_mailbox`, `recipient_guest_id` | Who receives it: one person, a shared mailbox (`membership`, `support` or `enquiries`), or a guest of an event, by email only. The address is looked up when sending |
| `status`, `created_at`, `settled_at`                           | queued, sending, held (no email service), sent, failed or cancelled, with times. Sent and cancelled are final                                                        |
| `by_email`, `in_portal`, `read_at`                             | Where it appears, and when the person read it                                                                                                                        |
| `attempts`, `claimed_at`, `last_error`                         | Number of tries, when the last began, and a short code. Never an address                                                                                             |

### `support_request`

What somebody asked on the Support page, until the email with it has gone. Then the words are erased, and the row stays. It cannot be changed
in another way, or deleted. Serves OPS-11. See [decision 45](decisions/0045-support-and-legal-pages.md).

| Column                                     | Meaning                                                      |
| ------------------------------------------ | ------------------------------------------------------------ |
| `id`, `category`                           | Key, from which the reference is made, and what it is about  |
| `full_name`, `email`, `subject`, `message` | **P** As typed, and not checked. Empty once erased           |
| `created_at`, `erased_at`                  | When asked, and when the email had gone and this was emptied |

### `contact_enquiry`

What somebody wrote on the Contact page of the website. The words are erased once somebody marks it as answered or as spam, or, where the list of
enquiries is closed, once the email with it has gone. The row stays. It cannot be changed in another way, or deleted. Kept apart from questions to
support. Serves OPS-11. See [decision 47](decisions/0047-website-pages-and-enquiries.md) and [decision 55](decisions/0055-enquiries-in-the-dashboard.md).

| Column                                     | Meaning                                                                           |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `id`, `category`                           | Key, from which the reference is made, and what it is about                       |
| `full_name`, `email`, `subject`, `message` | **P** As typed, and not checked. Empty once erased                                |
| `phone`                                    | **P** Only if the person gave one. Empty once erased                              |
| `created_at`, `erased_at`                  | When written, and when this was emptied                                           |
| `settled_as`, `settled_by`                 | `answered` or `spam`, and who marked it. Both or none, and only on an emptied row |

### `optional_message_choice`

Append-only. Each answer about optional messages. The latest counts, and no answer means no. Nothing optional exists yet. Serves MEM-12.

| Column                 | Meaning                                       |
| ---------------------- | --------------------------------------------- |
| `id`, `user_id`        | Key and person                                |
| `agreed`               | Yes or no                                     |
| `wording`, `chosen_at` | Which version of the words they saw, and when |

### `approval_request`

Asks for approval of one exact version. Serves SEC-03, FIN-08, EDU-07.

| Column                                 | Meaning                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `id`, `kind`                           | Key, and what is being approved                                                                                |
| `required_approvals`                   | 1 or 2. A payment match and a January register always need 2, a handover always 1 besides the person who asked |
| `requested_by`, `reason`, `created_at` | Who asked, why and when                                                                                        |
| `withdrawn_at`                         | Cancelled by the requester. Not possible once decided                                                          |

### `approval_decision`

Append-only. One return closes the request; a new request is then needed.

| Column                             | Meaning                                                                |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `id`, `request_id`                 | Keys                                                                   |
| `decided_by`, `acting_role`        | Who, and in which role. They must hold it, and cannot be the requester |
| `decision`, `reason`, `decided_at` | approved or returned, why and when                                     |

## Members

### `member`

One person known to the chapter, separate from the sign-in account. Serves MEM-05, MEM-09.

| Column                       | Meaning                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `id`                         | Internal key                                                                                    |
| `user_id`                    | Linked account. Empty for a member who has not signed in, or whose record was joined to another |
| `chapter_id`                 | Permanent, unique ID. Set once, never changed. Its format waits for D06                         |
| `full_name`, `contact_email` | **P** Name and contact address                                                                  |
| `chapter_status`             | Current status. Changed only through the table below                                            |
| `created_at`, `updated_at`   | Record times                                                                                    |

### `chapter_status_change`

Append-only history. Adding a row changes the member's status in the same step.

| Column                             | Meaning                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `id`, `member_id`                  | Keys                                                                       |
| `from_status`, `to_status`         | The step. An empty start marks the first entry                             |
| `reason`, `actor_id`, `changed_at` | Why, who (empty for the system) and when                                   |
| `request_id`                       | The approved request. Needed to suspend, to lift a suspension and to close |

### `member_profile`

What a member chooses to add. Everything is optional and hidden by default. Serves MEM-13, MEM-15, MEM-18.

| Column                                                         | Meaning                                                                                                                                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `member_id`                                                    | Key                                                                                                                                                              |
| `phone`, `city`, `region`, `country`, `birthday`               | **P** Contact and personal details. `region` is a state of Nigeria, or a region elsewhere. Nobody but the member sees the birthday. The final list waits for D05 |
| `biography`, `coaching_niche`, `linkedin_url`, `photo_file_id` | **P** Professional details                                                                                                                                       |
| `show_in_directory`, `show_email`, `show_phone`                | The member's own choices. All start as no                                                                                                                        |
| `updated_at`                                                   | Record time                                                                                                                                                      |

### `privacy_request`

What a person asks about their own data. A person in Membership answers it; the portal changes nothing by itself. Serves SEC-08.

| Column                     | Meaning                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| `id`, `user_id`            | Keys. The person who asked, with or without a member record        |
| `kind`                     | correction, copy, deletion or limit. One open request of each kind |
| `details`, `answer`        | **P** What they asked, and what they were told                     |
| `status`                   | received, assigned, done, declined or withdrawn                    |
| `assigned_to`              | Who handles it. Never the person who asked                         |
| `settled_by`, `settled_at` | Who ended it and when. Nothing changes afterwards                  |
| `created_at`               | Record time                                                        |

### `privacy_request_step`

Every step of a privacy request. Append-only.

| Column                   | Meaning                                             |
| ------------------------ | --------------------------------------------------- |
| `id`, `request_id`       | Keys                                                |
| `status`, `assigned_to`  | The step, and who received the request              |
| `note`                   | **P** For Membership only. The person never sees it |
| `actor_id`, `created_at` | Who and when                                        |

### `affiliation_claim`

What a person says about ICF Global. Append-only and never proof. Serves MEM-01, MEM-14.

| Column                                   | Meaning               |
| ---------------------------------------- | --------------------- |
| `id`, `member_id`                        | Keys                  |
| `global_id`, `credential`, `valid_until` | **P** What they claim |
| `submitted_by`, `created_at`             | Who and when          |

### `verified_global_id`

Confirmed by Membership from evidence. A member without a Global ID has no row. Serves MEM-06.

| Column                         | Meaning                                                       |
| ------------------------------ | ------------------------------------------------------------- |
| `id`, `member_id`              | Keys                                                          |
| `global_id`                    | **P** Capitals, no outer spaces. Held by one member at a time |
| `evidence`, `evidence_file_id` | What was checked                                              |
| `verified_by`, `verified_at`   | Who and when. Never the member                                |
| `ended_at`, `end_reason`       | The link was wrong or ended                                   |

### `verified_credential`

As above, for an ICF credential.

| Column                         | Meaning                          |
| ------------------------------ | -------------------------------- |
| `id`, `member_id`              | Keys                             |
| `credential`, `valid_until`    | Credential and its last day      |
| `evidence`, `evidence_file_id` | What was checked                 |
| `verified_by`, `verified_at`   | Who and when. Never the member   |
| `ended_at`, `end_reason`       | When and why it stopped counting |

### `global_status_check`

Append-only, dated findings about Global status. The newest counts; no row means not claimed. Serves MEM-07, MEM-09.

| Column                       | Meaning                                                           |
| ---------------------------- | ----------------------------------------------------------------- |
| `id`, `member_id`            | Keys                                                              |
| `status`, `valid_until`      | not_claimed, claimed, valid, expired or unclear, and the last day |
| `source`, `report_date`      | Where it came from                                                |
| `recorded_by`, `recorded_at` | Who (empty for an import) and when                                |

### `membership_term`

A period of membership. Terms of one member cannot overlap. Serves MEM-11.

| Column                              | Meaning                                           |
| ----------------------------------- | ------------------------------------------------- |
| `id`, `member_id`                   | Keys                                              |
| `tier_code`, `starts_on`, `ends_on` | Tier and dates from the approved rules (D02, D03) |
| `ended_early_on`, `end_reason`      | An early end                                      |
| `created_by`, `created_at`          | Who and when                                      |

### `member_request`

A change to protected details that waits for a second person. The approval itself is an `approval_request`. One of each kind may be open for a
member. Serves MEM-06, MEM-08, MEM-14.

| Column                                   | Meaning                                                                                               |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`, `approval_request_id`              | Key, and the approval it waits for                                                                    |
| `kind`                                   | global_id, global_id_end, credential, merge, link_account, recover_email, chapter_status or full_name |
| `member_id`, `other_member_id`           | The record, and the duplicate in a merge                                                              |
| `value`, `old_value`                     | **P** What it would become, and what it was when asked. May hold an email or a Global ID              |
| `valid_until`, `evidence_on`             | Last day and date of the evidence                                                                     |
| `basis`                                  | What shows that two records are one person: document, global_id, contact or name_or_email             |
| `evidence_file_id`                       | The document, if any                                                                                  |
| `created_at`, `settled_at`, `applied_at` | When asked, when closed, and when the change was made                                                 |

### `member_merge`

Append-only. A duplicate that was joined to the record that stays. Nothing new can be written to the duplicate. Serves MEM-08.

| Column                             | Meaning                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| `request_id`                       | Key, and the approved request                                                  |
| `member_id`, `duplicate_member_id` | The record that stays, and the one that was closed. A duplicate is joined once |
| `account_moved`, `merged_at`       | Whether a sign-in account moved with it, and when                              |

### `member_invite`

An existing record offered to an account. Only that account can answer. One may be open for each member and each account. Serves MIG-04.

| Column                               | Meaning                                               |
| ------------------------------------ | ----------------------------------------------------- |
| `id`, `member_id`, `user_id`         | Key, the record and the account                       |
| `request_id`                         | The approved request, when the account existed before |
| `reason`, `invited_by`, `created_at` | Why, who and when                                     |
| `expires_at`                         | After this it cannot be accepted                      |
| `answer`, `answered_at`              | accepted, declined or cancelled, and when             |

### `activation_request`

Somebody says that they are already a member and asks for an account. Membership sees it once the address is confirmed. It joins nobody to a
record: an invitation does that. One may be open for each account. Rows cannot be deleted. Serves MIG-04, MEM-08.

| Column                                    | Meaning                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `id`, `user_id`                           | Key, and the account without a password, or the existing one, of that address |
| `full_name`                               | **P** What was typed on the public page                                       |
| `claimed_chapter_id`, `claimed_global_id` | **P** What the person says. Not checked                                       |
| `created_at`, `confirmed_at`              | When asked, and when the link in the email was used                           |
| `outcome`, `reason`                       | replaced, invited or closed. Closing needs a reason                           |
| `settled_by`, `settled_at`                | Who answered, never the person, and when                                      |

### `email_change`

A new sign-in address that waits for its link. The account keeps the old one until then.

| Column                     | Meaning                                                                     |
| -------------------------- | --------------------------------------------------------------------------- |
| `id`, `user_id`            | Key and account                                                             |
| `request_id`               | The approved recovery. Empty when the person asked themselves               |
| `old_email`, `new_email`   | **P** The two addresses                                                     |
| `token_hash`               | **S** Fingerprint of the link in the email. The link itself is never stored |
| `created_at`, `expires_at` | When asked, and when the link stops working                                 |
| `result`, `settled_at`     | used or cancelled, and when                                                 |

## Applications

### `application`

One person can have one open application. Serves MEM-01.

| Column                           | Meaning                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `id`, `reference`                | Key, and the random reference given to the applicant. It never changes               |
| `applicant_user_id`, `member_id` | The account, and the member record once it exists                                    |
| `status`                         | Current status. Changed only through the table below                                 |
| `answers`                        | **P** Answers to the draft field list, checked by the portal. The list waits for D05 |
| `created_at`, `updated_at`       | Record times                                                                         |

### `application_change`

Append-only history. Adding a row changes the application's status. Serves MEM-03.

| Column                             | Meaning                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `id`, `application_id`             | Keys                                                                     |
| `from_status`, `to_status`         | The step                                                                 |
| `actor_id`, `reason`, `changed_at` | Who, why and when. Decisions need a reason and cannot be the applicant's |

### `application_evidence`

What the applicant sent. Append-only.

| Column                            | Meaning                                                             |
| --------------------------------- | ------------------------------------------------------------------- |
| `id`, `application_id`, `file_id` | Keys                                                                |
| `kind`                            | What the applicant says it shows: `credential`, `global` or `other` |
| `submitted_by`, `created_at`      | Who and when                                                        |

### `application_declaration`

Append-only. What the applicant agreed to when sending. Serves MEM-01.

| Column                 | Meaning                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `id`, `application_id` | Keys                                                                                  |
| `statement`            | accurate, privacy_notice or global_check. Once each                                   |
| `wording`              | Version of the words they saw. `placeholder` means no approved privacy notice existed |
| `agreed_at`            | When                                                                                  |

### `application_match`

Append-only. Someone already known who may be the same person. A hint for Membership. Nothing is merged and the applicant is not told.
Serves MEM-02.

| Column                              | Meaning                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `id`, `application_id`              | Keys                                                                    |
| `member_id`, `other_application_id` | The possible match: a member or another application                     |
| `reasons`                           | What agrees: global_id, email, phone, linkedin or name. Never the value |
| `found_at`                          | When                                                                    |

### `application_version`

Append-only. What Membership received each time. A reply adds a version and never replaces one. Serves MEM-03.

| Column                            | Meaning                                                           |
| --------------------------------- | ----------------------------------------------------------------- |
| `id`, `application_id`, `version` | Keys, and the number from 1                                       |
| `answers`                         | **P** The answers as sent                                         |
| `file_ids`                        | The documents that belonged to this version                       |
| `note`                            | **P** The applicant's message with a reply                        |
| `accurate_wording`, `sent_at`     | Version of the "details are true" statement, and when it was sent |

### `application_assignment`

Append-only. The newest row says who looks after the application. Never the applicant. Serves MEM-03.

| Column                       | Meaning                         |
| ---------------------------- | ------------------------------- |
| `id`, `application_id`       | Keys                            |
| `assigned_to`                | The person, or empty for nobody |
| `assigned_by`, `assigned_at` | Who chose, and when             |

### `evidence_review`

Append-only. Kept apart from the evidence, so a claim never looks verified.

| Column                       | Meaning                                |
| ---------------------------- | -------------------------------------- |
| `id`, `evidence_id`          | Keys                                   |
| `outcome`, `reason`          | accepted, rejected or unclear, and why |
| `reviewed_by`, `reviewed_at` | Who and when. Never the applicant      |

## Imports

A holding area. Nothing here is a member record, and nothing leaves it before an approval. **It holds personal data**, for a period that waits
for D21.

### `import_batch`

One file to import. Serves MEM-07, MIG-03.

| Column                       | Meaning                                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `reference`            | Key, and the name people use                                                                                                                                                           |
| `source`                     | `master_list`, `global_report`, `historic_form`, `payment_history`, `opening_balance`, or a sheet of the January register: `interim_renewals`, `interim_payments`, `interim_unmatched` |
| `file_id`, `file_sha256`     | The private file and its fingerprint. The same file cannot be open or committed twice                                                                                                  |
| `version_label`, `file_date` | What the sender calls this version, and the day it describes                                                                                                                           |
| `status`                     | `uploaded`, `checking`, `failed`, `review`, `committed` or `cancelled`. Only the listed steps are possible                                                                             |
| `problem`                    | Why the whole file could not be read                                                                                                                                                   |
| `uploaded_by`                | Can never approve it                                                                                                                                                                   |
| `created_at`, `updated_at`   | Times                                                                                                                                                                                  |

### `import_check`

Append-only. One dry run. The highest number counts. Serves MIG-03.

| Column                         | Meaning                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `id`, `import_id`, `number`    | Keys, and the number from 1                                                                             |
| `columns`                      | Our fields and the headings chosen for them                                                             |
| `ignored`                      | Headings nobody chose. Their contents are not copied                                                    |
| `date_format`                  | Order of day and month, chosen by a person                                                              |
| `positive_means`               | For opening balances: what a balance without a minus sign means, `owes` or `credit`. Chosen by a person |
| `currency`                     | What every amount is in, as a person said, when the file has no currency column                         |
| `requested_by`, `requested_at` | Who and when                                                                                            |

### `import_row`

Append-only. One row as one dry run read it. A proposal, never a fact. Serves MEM-08.

| Column                         | Meaning                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `id`, `check_id`, `row_number` | Keys, and the row number a spreadsheet shows                                 |
| `data`                         | **P** The chosen columns only                                                |
| `result`                       | `ready`, `no_change`, `duplicate`, `conflict`, `held` or `rejected`          |
| `reasons`, `notes`             | Codes for why, and for what else is worth knowing                            |
| `member_id`                    | Found by an exact Chapter ID or a verified Global ID only                    |
| `candidates`                   | People who may be the same, with the reasons and the confidence. A hint only |

### `import_row_decision`

Append-only. What a reviewer said about a row. The newest counts. Serves MEM-08.

| Column                               | Meaning                                    |
| ------------------------------------ | ------------------------------------------ |
| `id`, `row_id`                       | Keys                                       |
| `decision`                           | `same_person`, `new_person` or `leave_out` |
| `member_id`                          | Who it is, for `same_person`               |
| `reason`, `decided_by`, `decided_at` | Why, who and when                          |

### `import_commit`

Append-only. The approval, once for each import. Serves MIG-03.

| Column                                 | Meaning                                                   |
| -------------------------------------- | --------------------------------------------------------- |
| `id`, `import_id`, `check_id`          | Keys, and the exact dry run that was approved             |
| `reason`, `approved_by`, `approved_at` | Why, who and when. Never the person who uploaded the file |

### `import_row_outcome`

Append-only. What happened to every row, so that totals add up. Serves MIG-03.

| Column                | Meaning                                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `row_id`, `commit_id` | Keys                                                                                                                                                                                                    |
| `outcome`             | `member_created`, `chapter_id_added`, `global_id_linked`, `status_recorded`, `details_added`, `payment_recorded`, `balance_recorded`, `renewal_recorded`, `unmatched_listed`, `no_change` or `left_out` |
| `why`                 | Why a row was left out                                                                                                                                                                                  |
| `member_id`           | The member concerned                                                                                                                                                                                    |

### `import_report`

Append-only. What one dry run read, to compare with another run of the same file. Serves MIG-03.

| Column               | Meaning                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `check_id`           | Key, and the dry run                                                 |
| `heading_row`        | Where the headings were. The January register has a title above them |
| `rows`, `empty_rows` | Rows read, and register rows that hold only a printed number         |
| `result_sha256`      | A fingerprint of every row, its result and its reasons               |
| `created_at`         | When                                                                 |

### `import_control`

Append-only. What the owner of the source says it holds. Serves MIG-03.

| Column                 | Meaning                                   |
| ---------------------- | ----------------------------------------- |
| `check_id`, `currency` | Keys                                      |
| `rows`, `amount_minor` | The stated number of rows and their total |

### `import_total`

Append-only. Money by calendar year. Serves MIG-03.

| Column                                    | Meaning                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `check_id`, `stage`, `period`, `currency` | Keys. The stage is `file`, `before`, `added` or `after`. The period is a year, or `unknown` |
| `rows`, `amount_minor`                    | How many, and their total. Before plus added equals after, or the approval is undone        |

### `import_explanation`

Append-only. Why the stated totals, the file and what goes in do not agree. The newest counts. Serves MIG-03.

| Column                                   | Meaning                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `id`, `check_id`                         | Keys                                                                                      |
| `difference`                             | A fingerprint of the difference it explains. Another difference needs another explanation |
| `reason`, `explained_by`, `explained_at` | Why, who and when                                                                         |

### `earlier_payment`

Append-only. A payment from before the portal, from ICF Nigeria's own records. Not a `payment`: it settles no invoice, activates nobody and gets
no receipt. Serves MIG-02, MIG-03.

| Column                                | Meaning                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `id`, `member_id`, `row_id`           | Keys. The row leads to the file, the approval and the reason                   |
| `source_reference`                    | The reference in the source. Unique, so the same payment cannot be added twice |
| `paid_on`, `amount_minor`, `currency` | As the source gives them. Never filled in here                                 |
| `receipt_number`                      | The receipt that was already issued, exactly as written                        |
| `payer_name`, `purpose`               | **P** As the source gives them                                                 |
| `created_at`                          | When it was added                                                              |

### `opening_balance`

Append-only. What a member owed on one day before the portal. Never an invoice. Serves MIG-03.

| Column                      | Meaning                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| `id`, `member_id`, `row_id` | Keys                                                                |
| `as_at`                     | The day it describes. One balance for each member, currency and day |
| `amount_minor`, `currency`  | Above zero is owed. Below zero is a credit                          |
| `created_at`                | When it was added                                                   |

### `register_request`

Append-only. Asks two directors to add the January register: exactly these three dry runs, or nothing. Serves MIG-05, MIG-06.

| Column                                                         | Meaning                                                                          |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `id`, `approval_request_id`                                    | Key, and the approval it waits for                                               |
| `renewal_year`                                                 | The membership year these dues are for, as a person typed it. No sheet says it   |
| `renewals_check_id`, `payments_check_id`, `unmatched_check_id` | The dry run of each sheet                                                        |
| `contents`                                                     | A fingerprint of everything that would be added. If it changes, the request ends |
| `created_at`                                                   | When                                                                             |

### `interim_renewal`

Append-only. Dues that ICF Nigeria agreed by hand before the portal opened. Not an invoice: it activates nobody. One for each member and year. Serves MIG-06.

| Column                                    | Meaning                                                          |
| ----------------------------------------- | ---------------------------------------------------------------- |
| `id`, `member_id`, `row_id`, `request_id` | Keys. The row leads to the file, the request to both approvals   |
| `renewal_year`                            | The year. No portal invoice for dues can exist beside it         |
| `renewal_reference`                       | The reference in the register. Unique                            |
| `tier`, `purpose`, `confirmed_on`         | As the register gives them. The tier is words, not a portal tier |
| `amount_minor`, `currency`                | What was due                                                     |
| `created_at`                              | When it was added                                                |

### `interim_payment`

Append-only. Money that the register counted for one renewal. Not a `payment`: no portal total holds it. Serves MIG-06.

| Column                                     | Meaning                                                         |
| ------------------------------------------ | --------------------------------------------------------------- |
| `id`, `renewal_id`, `row_id`, `request_id` | Keys                                                            |
| `source_reference`                         | The payment number in the register. Unique                      |
| `bank_reference`                           | Unique, also against the bank lines and payments of the portal  |
| `paid_on`, `amount_minor`, `currency`      | As the register gives them                                      |
| `payer_name`                               | **P** Who paid                                                  |
| `receipt_number`                           | The receipt that was already issued. Unique. No new one is made |
| `created_at`                               | When it was added                                               |

### `interim_unmatched`

Append-only. Money in the register that nobody has claimed. It counts for no member. Serves MIG-06.

| Column                                | Meaning                                                   |
| ------------------------------------- | --------------------------------------------------------- |
| `id`, `row_id`, `request_id`          | Keys                                                      |
| `source_reference`, `bank_reference`  | Its number in the register, and the reference of the bank |
| `paid_on`, `amount_minor`, `currency` | As the register gives them                                |
| `refund_requested`                    | Whether the register says that the money should go back   |
| `created_at`                          | When it was added                                         |

## Finance

Amounts ending in `_minor` are whole minor units, such as kobo. No table can hold card details (SEC-06).

### `fee_schedule`

One version of the fees. Holds no real fee until D02 is decided. Serves FIN-01.

| Column                                           | Meaning                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `id`, `name`, `version`                          | Key and version                                                                      |
| `currency`, `effective_from`, `effective_to`     | Currency and dates                                                                   |
| `status`                                         | draft, approved or retired. Frozen once sent for approval                            |
| `drafted_by`, `created_at`                       | Who and when                                                                         |
| `approval_request_id`, `approved_at`             | The approval                                                                         |
| `renewal_year`, `term_starts_on`, `term_ends_on` | Only for dues: the membership year and its first and last day                        |
| `due_on`, `due_days`                             | When invoices are due: a fixed day, or days after issue. Exactly one before approval |

### `fee_rule`

| Column                      | Meaning                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| `id`, `schedule_id`, `code` | Keys. The code is unique in its schedule                                                           |
| `purpose`, `description`    | membership, joining, renewal, event or other                                                       |
| `amount_minor`              | The fee. Never zero until D07 is decided                                                           |
| `tier_code`, `tier_name`    | Only for dues. No tier exists until D02 is decided                                                 |
| `global_statuses`           | Only for annual dues: the ICF Global statuses that lead to this tier (not_claimed, valid, expired) |

### `payer`

Who pays, which may not be the member who benefits. Serves FIN-04.

| Column                    | Meaning                                       |
| ------------------------- | --------------------------------------------- |
| `id`, `kind`              | Key, and person or organisation               |
| `name`, `email`           | **P** Contact                                 |
| `member_id`, `created_at` | Set if the payer is a member, and record time |

### `invoice`

Frozen once issued. A mistake is voided and replaced. Serves FIN-02, FIN-04.

| Column                                                      | Meaning                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `id`, `reference`                                           | Key and unique reference                                                            |
| `member_id`, `payer_id`                                     | Who benefits and who pays                                                           |
| `fee_schedule_id`, `currency`, `total_minor`                | Fee version and total, which must equal the lines                                   |
| `status`                                                    | draft, issued or void                                                               |
| `period_label`, `term_starts_on`, `term_ends_on`, `due_on`  | What it covers and when it is due                                                   |
| `created_by`, `created_at`, `issued_by`, `issued_at`        | Who and when                                                                        |
| `voided_by`, `voided_at`, `void_reason`                     | Only possible while no money is applied                                             |
| `replaces_invoice_id`                                       | The void invoice this one replaces                                                  |
| `beneficiary_name`, `beneficiary_chapter_id`, `payer_name`  | **P** Copied when issued                                                            |
| `renewal_year`, `tier_code`, `tier_name`                    | Only for dues, copied when issued. One issued dues invoice for each member and year |
| `global_status`, `global_status_check_id`, `application_id` | Only for dues: the status used, and the finding or approved application behind it   |

### `invoice_line`

Serves FIN-03. Every line must match a fee in the approved schedule. Dues are never on one invoice with another purpose.

| Column                                   | Meaning                       |
| ---------------------------------------- | ----------------------------- |
| `id`, `invoice_id`, `position`           | Keys and order                |
| `purpose`, `fee_rule_id`, `description`  | What it is for                |
| `quantity`, `unit_minor`, `amount_minor` | Amount is quantity times unit |

### `payment_attempt`

One try at paying online. Never counts as a payment. What it is for is fixed when it starts. One open attempt for each invoice. Serves FIN-04, FIN-05.

| Column                                       | Meaning                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `id`, `invoice_id`                           | Keys                                                                                           |
| `provider`, `provider_reference`             | Unique together. The reference is made by the server and says nothing about the person         |
| `amount_minor`, `currency`, `purpose`        | What was asked for. The currency must match the invoice                                        |
| `started_by`, `created_at`, `expires_at`     | Who started it, when, and when the checkout ends                                               |
| `payer_id`, `payer_name`, `beneficiary_name` | **P** Who pays and who benefits, copied when it starts. No payer record when they are the same |
| `status`, `settled_at`                       | started, pending, verified, failed, mismatched or expired, and when the answer came            |
| `checkout_url`, `checked_at`                 | The provider's page, shown only to the member, and the last time we asked                      |
| `reported_minor`, `reported_currency`        | What the provider said was paid. "Verified" only if it agrees                                  |
| `late`                                       | Confirmed after the portal had given up on it                                                  |
| `reported_paid_at`                           | When the provider says it was paid                                                             |
| `hold_reason`                                | Why confirmed money is not posted: not_issued or over_balance. Empty otherwise                 |

### `provider_event`

Notices from a payment provider, kept so a repeat is recognised. The notice itself is not stored. "Posted" needs its payment, and posted or ignored is final. Serves FIN-06.

| Column                                   | Meaning                                                                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `provider`, `event_key`            | Unique together                                                                                                                   |
| `kind`, `provider_reference`             | What it was about                                                                                                                 |
| `outcome`, `received_at`, `processed_at` | received, posted, ignored, held or resolved, with times. Resolved: held, and then dealt with by an approved correction or closure |
| `attempt_id`                             | The attempt it was about, once known                                                                                              |
| `hold_reason`                            | Why a person must look: also unknown_reference, mismatched, not_confirmed or correction                                           |

### `bank_statement`

One imported file. The same file is refused twice. Serves FIN-08, FIN-11.

| Column                                                   | Meaning                                                          |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`, `file_sha256`, `file_id`                           | Key, fingerprint and file                                        |
| `account_label`, `currency`                              | Which account. Never the full account number                     |
| `starts_on`, `ends_on`, `opening_minor`, `closing_minor` | Period and balances. The lines must lead from one to the other   |
| `lines`, `already_known`                                 | Lines in the file, and how many an earlier statement already had |
| `imported_by`, `imported_at`                             | Who and when                                                     |
| `layout_id`                                              | The columns that were used. Empty for the portal's own layout    |

### `statement_layout`

Which column of a bank's file holds what, for one account. Append-only: the newest one counts. Serves FIN-11.

| Column                                                  | Meaning                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| `id`, `account_label`                                   | Key, and the account. Never the full number                         |
| `date_column`, `description_column`, `reference_column` | Headings in the bank's file. A reference is optional                |
| `money_in_column`, `money_out_column`, `amount_column`  | Either the first two, or one column with a minus sign for money out |
| `created_by`, `created_at`                              | Who and when                                                        |

### `bank_entry`

One statement line exactly as reported. Append-only. Serves FIN-11, FIN-13.

| Column                                  | Meaning                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------- |
| `id`, `statement_id`, `line_number`     | Keys                                                                       |
| `external_key`                          | Made from the bank's details, so an overlapping statement cannot repeat it |
| `booked_on`, `amount_minor`, `currency` | Money out is negative                                                      |
| `narration`, `bank_reference`           | **P** Bank wording, which may name people                                  |

### `payment_match`

One version of the proposed owner of a transfer. Append-only. Nothing is posted until two people approve this version. A new version starts with no approval. Serves FIN-08.

| Column                            | Meaning                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `id`, `bank_entry_id`, `currency` | Keys                                                                           |
| `approval_request_id`             | The joint approval                                                             |
| `version`                         | 1, 2, 3 for each transfer                                                      |
| `payer_kind`, `payer_name`        | **P** Who sent the money, as the evidence shows it                             |
| `credit_minor`                    | What no invoice takes. Shares and credit equal the transfer (D07)              |
| `duplicate_note`                  | Why this is not the same money as a similar line. Compulsory when there is one |
| `evidence`, `created_at`          | **P** How the evidence shows it                                                |
| `evidence_file_id`                | Not used since P20. See `payment_match_evidence`                               |

### `payment_match_evidence`

The exact documents behind one version. Append-only. Serves FIN-08.

| Column                          | Meaning                                   |
| ------------------------------- | ----------------------------------------- |
| `id`, `match_id`, `evidence_id` | Keys. Each document once for each version |

### `transfer_evidence`

A document that helps to say whose money a transfer is. Append-only. It never records money. Serves FIN-08.

| Column                                                                        | Meaning                                                         |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `id`, `reference`                                                             | Key and its own number, such as EVD-000001                      |
| `kind`, `file_id`                                                             | transfer_slip, payer_letter, bank_advice or other, and the file |
| `payer_name`, `amount_minor`, `currency`, `paid_on`, `bank_reference`, `note` | **P** What the document says, as Finance read it                |
| `replaces_id`                                                                 | The earlier document that this one replaces, once               |
| `added_by`, `created_at`                                                      | Who and when                                                    |

### `bank_entry_mark`

Finance says that a line is a payout of the payment provider, so nobody can match it to a member. Serves FIN-08, FIN-11.

| Column                               | Meaning                                    |
| ------------------------------------ | ------------------------------------------ |
| `id`, `bank_entry_id`                | Keys. One open mark for each line          |
| `reason`, `marked_by`, `created_at`  | Why, who and when                          |
| `ended_at`, `ended_by`, `end_reason` | Filled in together when the mark is undone |

### `transfer_assignment`

Who works on a transfer. Append-only: the newest row counts. Serves FIN-08.

| Column                                               | Meaning                    |
| ---------------------------------------------------- | -------------------------- |
| `id`, `bank_entry_id`                                | Keys                       |
| `assigned_to`, `assigned_by`, `reason`, `created_at` | Who, by whom, why and when |

### `payment_match_line`

| Column                         | Meaning                                     |
| ------------------------------ | ------------------------------------------- |
| `id`, `match_id`, `invoice_id` | Keys. One transfer may cover several people |
| `amount_minor`, `currency`     | The approved share                          |

### `payment`

Money the provider or bank confirmed. Append-only. Serves FIN-05, FIN-06.

| Column                                                | Meaning                                                   |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `id`, `reference`                                     | Keys                                                      |
| `channel`, `provider`, `external_reference`           | gateway or bank_transfer. A provider reference posts once |
| `attempt_id`, `bank_entry_id`, `match_id`             | The proof. Each is used once                              |
| `payer_id`, `amount_minor`, `currency`                | Who and how much. Must equal the proof                    |
| `paid_at`, `verified_at`, `recorded_by`, `created_at` | When it was paid and verified, and who recorded it        |

### `allocation`

Applies a payment to an invoice. Append-only, and never more than the payment. Serves FIN-04, FIN-07.

| Column                            | Meaning                                                   |
| --------------------------------- | --------------------------------------------------------- |
| `id`, `payment_id`, `invoice_id`  | Keys                                                      |
| `amount_minor`, `currency`        | The currency must match both sides                        |
| `reversal_of_id`, `adjustment_id` | Set on a negative row, which undoes one whole earlier row |
| `created_by`, `created_at`        | Who and when                                              |

### `adjustment`

A refund, chargeback, reversal or exemption. Counts only once approved and posted. A refund is posted only when Finance records that it was made
outside the portal. One open correction for each payment, and never more than was paid. `correction_number` numbers them. Serves FIN-09.

| Column                                             | Meaning                                                                                        |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `id`, `reference`, `kind`                          | Keys and type                                                                                  |
| `payment_id`, `invoice_id`                         | The payment corrected, or the invoice exempted                                                 |
| `amount_minor`, `currency`, `reason`               | How much and why                                                                               |
| `approval_request_id`, `external_reference`        | The approval, and the reference of the refund or dispute outside the portal. Each is used once |
| `evidence`, `evidence_file_id`                     | What shows that the request is right, and a file if there is one                               |
| `executed_on`, `executed_note`, `executed_file_id` | When the money went back outside the portal, and what shows it                                 |
| `cancelled_at`, `cancelled_by`, `cancel_reason`    | An approved refund that was never made                                                         |
| `created_at`, `posted_at`, `posted_by`             | When, and who posted it                                                                        |

### Payment balance

`payment_balance` is a view, worked out when read. For each payment: the amount, the part on invoices (`allocated_minor`), the part that went back
(`returned_minor`) and the credit that is neither (`credit_minor`). The three always add up to the amount.

### `instalment_plan`

Permission to pay one invoice in parts. One in force for each invoice. Its parts never change. Draft until D07. Serves FIN-07.

| Column                               | Meaning                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------- |
| `id`, `invoice_id`                   | Keys                                                                    |
| `total_minor`, `currency`            | The balance on the day it was asked for. The parts add up to it exactly |
| `reason`, `approval_request_id`      | Why, and the approval                                                   |
| `created_at`, `approved_at`          | When it was asked for, and when it began                                |
| `ended_at`, `ended_by`, `end_reason` | Set together when Finance ends it                                       |

### `instalment`

One part. Append-only. The currency is on the plan. Whether it is paid is worked out from the balance of the invoice.

| Column                      | Meaning                      |
| --------------------------- | ---------------------------- |
| `id`, `plan_id`, `position` | Keys, and the order, 1 to 12 |
| `amount_minor`, `due_on`    | How much, and by when        |

### `exception_closure`

What two people agreed about money or a notice that can never be recorded. It never records money. Serves FIN-06, FIN-07.

| Column                                               | Meaning                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| `id`, `attempt_id`, `notice_id`                      | Key, and either the attempt or the notice                   |
| `finding`                                            | returned, not_received or not_ours                          |
| `evidence`, `evidence_file_id`, `external_reference` | What shows it. Returned money needs the outside reference   |
| `approval_request_id`, `created_at`, `closed_at`     | The approval, when it was asked for, and when it was closed |

### `membership_review`

Dues that had made or renewed a membership are open again after a correction. Written by the portal. While it is open, automatic lapsing waits.
Draft until D07 and D28. Serves FIN-09, MEM-04, MEM-11.

| Column                                           | Meaning                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| `id`, `member_id`, `invoice_id`, `adjustment_id` | Keys. One open review for each invoice                                  |
| `opened_at`, `closed_at`, `closed_by`            | When, and who closed it. Empty when the dues were settled again         |
| `outcome`, `note`                                | settled, kept or status_change, and why. It changes no status by itself |

### `receipt`

One per allocation. Confirms a verified payment, not that the bank has settled it. Serves FIN-10.

| Column                             | Meaning                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `id`, `reference`, `allocation_id` | Keys                                                                                                   |
| `issued_at`, `file_id`             | When. No file is made: the receipt is a page that can be printed (P21)                                 |
| `balance_minor`, `currency`        | What the invoice still owed at that moment. Together or not at all. Empty for receipts from before P21 |

### `settlement`

What a provider says it paid out. Serves FIN-11.

| Column                                                    | Meaning                                                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `id`, `provider`, `provider_reference`                    | Unique together                                                                                      |
| `currency`, `gross_minor`, `deduction_minor`, `net_minor` | Net is gross less deductions                                                                         |
| `settled_on`, `imported_at`                               | Dates                                                                                                |
| `bank_entry_id`, `reconciled_at`, `reconciled_by`         | Filled in together once the bank agrees                                                              |
| `file_id`, `file_sha256`, `imported_by`                   | The report, its fingerprint and who added it. Together or not at all. The same file is refused twice |

### `settlement_line`

One line of a payout report. With a report, the lines must add up to the payout and one line counts once for each provider.

| Column                                                    | Meaning                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`, `settlement_id`, `provider_reference`               | Keys                                                             |
| `payment_id`                                              | Empty while Finance investigates a line the portal does not know |
| `kind`                                                    | payment, refund, dispute or other                                |
| `line_number`, `paid_on`                                  | The row in the file, and the day the provider gives              |
| `currency`, `gross_minor`, `deduction_minor`, `net_minor` | Net is gross less deductions                                     |

### `difference_explanation`

Why two records do not agree, accepted by a second person. It changes no amount. Append-only except for the acceptance. Serves FIN-11.

| Column                                                    | Meaning                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `id`, `kind`                                              | Key, and what differs. A new kind of difference on the same record needs a new explanation |
| `line_id`, `payment_id`, `settlement_id`, `bank_entry_id` | Exactly one: what it is about                                                              |
| `evidence`, `evidence_file_id`                            | **P** Where it was seen, and an optional document                                          |
| `approval_request_id`                                     | The request, its reason and the decision                                                   |
| `created_at`, `agreed_at`                                 | When asked, and when accepted                                                              |

### `membership_activation`

Proof that a pending member became active. Written once by the portal itself, never changed. Serves MEM-04.

| Column                                    | Meaning                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `id`, `member_id`, `application_id`       | Key, the member and the approved application. One for each member       |
| `invoice_id`, `settled_minor`, `currency` | The dues invoice, and the verified money applied to it at that moment   |
| `term_id`, `activated_at`                 | The term that started, and when                                         |
| `global_status_check_id`                  | The finding in force. Empty if the approved application is the evidence |

### `renewal_cycle`

The approved renewal dates of one membership year. Approved versions never change; one is approved for each year. Serves MEM-11, MEM-12.

| Column                               | Meaning                                             |
| ------------------------------------ | --------------------------------------------------- |
| `id`, `renewal_year`, `version`      | Key, the membership year and its version            |
| `fee_schedule_id`                    | The one approved fee version it uses                |
| `opens_on`, `grace_ends_on`          | First day to renew, and the last day to pay         |
| `remind_on`                          | Up to 12 reminder days between those two            |
| `status`, `drafted_by`, `created_at` | draft, approved or retired, who started it and when |
| `approval_request_id`, `approved_at` | The President's approval                            |

### `membership_renewal`

Proof that a renewal was settled and which period it opened. Written once by the portal itself, never changed. Serves MEM-11.

| Column                                        | Meaning                                                       |
| --------------------------------------------- | ------------------------------------------------------------- |
| `id`, `member_id`, `invoice_id`               | Key, the member and the renewal invoice. One for each invoice |
| `term_id`, `renewed_at`                       | The new period, and when it was added                         |
| `from_status`                                 | active or lapsed, before the renewal                          |
| `settled_minor`, `exempted_minor`, `currency` | Verified money and approved exemption applied at that moment  |

### Renewal status

`renewal_status` is a view, worked out when read. For each approved cycle and member it gives renewed, on_hold, not_started, due, part_paid or
settled, whether a period covers today, and the invoice. Lists, reminders, lapsing and the database's checks all use it.

### Billing status

`invoice_balance` is a view, not a table, so nobody can type a billing status in. For each issued invoice it subtracts allocations
and posted exemptions from the total and gives due, part_paid, paid, overpaid or exempt. "Not invoiced" means there is no row.
A part payment settles nothing else: activation and renewal wait for the whole amount. That is a draft until D07.

## Education

### `event`

Serves EDU-01, EDU-02, EDU-11.

| Column                                             | Meaning                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `id`, `title`, `description`, `host_name`          | The event                                                                                                       |
| `starts_at`, `ends_at`, `time_zone`, `capacity`    | When, in UTC, and how many. Needed to publish                                                                   |
| `visibility`                                       | public, members or invited. Empty until chosen, and needed to publish. "Invited" is not used                    |
| `guests_allowed`                                   | People without a membership may register. Only for a public event                                               |
| `image_file_id`, `image_alt`                       | The picture and what it shows, always together                                                                  |
| `status`                                           | draft, published, cancelled or completed                                                                        |
| `attendance_rule_id`, `attendance_minimum_minutes` | The rule chosen, and a copy of its minutes. Empty until decided (D11). Without it nobody can be judged eligible |
| `credit_statement`, `credit_authorised_by`         | Credit wording and who authorised it. Always together. No page fills them in                                    |
| `zoom_meeting_id`                                  | Unique. Zoom account details are never stored                                                                   |
| `approval_request_id`, `published_at`              | The approval                                                                                                    |
| `created_by`, `created_at`, `updated_at`           | Who and when                                                                                                    |
| `cancelled_at`, `cancel_reason`                    | When and why                                                                                                    |

### `attendance_rule`

A rule for certificates that events can share. Empty until ICF Nigeria decides (D11). It never changes: another number is a new version. An event takes it only once a second person approved it. Serves EDU-01, EDU-07.

| Column                     | Meaning                                                                  |
| -------------------------- | ------------------------------------------------------------------------ |
| `id`, `name`, `version`    | Key, and a name with its version                                         |
| `minimum_minutes`          | How long someone must attend                                             |
| `scheduled_only`           | Yes: only time between the planned start and end counts                  |
| `approval_request_id`      | The approval. Empty only for rules from before P28, which cannot be used |
| `created_by`, `created_at` | Who and when                                                             |

### `certificate_template`

The words and signature of a certificate. It never changes: other words are a new version. A list takes it only once a second person approved it. Serves EDU-08.

| Column                                                  | Meaning                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------- |
| `id`, `name`, `version`                                 | Key, and a name with its version                                       |
| `title`, `lead`, `statement`                            | The title, and the words before and after the name. Never about credit |
| `signatory_name`, `signatory_role`, `signature_file_id` | **P** Who signs, and a picture of the signature. May be empty          |
| `show_minutes`                                          | Whether the minutes attended are printed                               |
| `approval_request_id`                                   | The approval                                                           |
| `created_by`, `created_at`                              | Who and when                                                           |

### `event_change`

New details for a published event. Hidden until approved; then the event takes them over. One waits at a time. Serves EDU-01.

| Column                                                                                       | Meaning                                                        |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `id`, `event_id`, `approval_request_id`                                                      | Keys and the approval                                          |
| `starts_at`, `ends_at`, `description`, `host_name`, `capacity`, `image_file_id`, `image_alt` | The details as they would be. Title and audience cannot change |
| `status`, `created_at`, `settled_at`                                                         | waiting, then applied, returned or withdrawn, with times       |

### `event_joining`

How to join. Apart from the event, so that a query about events never carries it. Only people with a place, and Education, see it. Serves EDU-03.

| Column                     | Meaning                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| `event_id`                 | Key                                                                |
| `link`, `note`             | **S** The link for participants. Never the link or key of the host |
| `updated_by`, `updated_at` | Who and when                                                       |

### `event_guest`

Someone without a membership who asked for a place. Never a member record. It holds no place until the emailed link is used. Serves EDU-03.

| Column                     | Meaning                                                |
| -------------------------- | ------------------------------------------------------ |
| `id`, `event_id`           | Keys                                                   |
| `full_name`, `email`       | **P** Contact                                          |
| `privacy_version`          | The privacy notice shown. Empty while none is approved |
| `asked_at`, `confirmed_at` | The link works for 24 hours after asking               |

### `registration`

One per event for each email address and each member. Serves EDU-03.

| Column                                    | Meaning                                         |
| ----------------------------------------- | ----------------------------------------------- |
| `id`, `event_id`, `member_id`, `guest_id` | Keys. A member or a confirmed guest, never both |
| `full_name`, `email`                      | **P** Contact                                   |
| `status`, `created_at`, `cancelled_at`    | registered or cancelled, with times             |
| `provider_registrant_id`                  | Zoom's identifier                               |

### `event_session`

The Zoom session of an event. Its number is in `event.zoom_meeting_id`. Serves EDU-04.

| Column                     | Meaning                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `event_id`                 | Key                                                                                                          |
| `kind`                     | meeting or webinar                                                                                           |
| `managed`                  | Yes: the portal made it and keeps it up to date. No: someone made it in Zoom, and the portal leaves it alone |
| `updated_by`, `updated_at` | Who and when                                                                                                 |

### `zoom_sync`

What Zoom should know: one row for a session and one for each registration. Holds no answer of Zoom and nothing personal. Never deleted. Serves EDU-04.

| Column                              | Meaning                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `id`, `event_id`, `registration_id` | Keys. Without a registration, the row is about the session itself              |
| `status`                            | waiting, done or failed                                                        |
| `version`                           | Goes up with each change, so that an older job cannot call a newer change done |
| `attempts`, `last_error`            | Tries since the last change, and our own word for what went wrong              |
| `created_at`, `updated_at`          | When                                                                           |

### `attendance_import`

One attendance report. The one that no other replaces is in use. The columns about reading the file are empty for reports from before P27. Serves EDU-05.

| Column                                                                                            | Meaning                                                                          |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `id`, `event_id`                                                                                  | Keys                                                                             |
| `source`, `content_sha256`, `file_id`                                                             | csv or zoom, the fingerprint and the original. The same content is refused twice |
| `imported_by`, `imported_at`                                                                      | Who and when                                                                     |
| `replaces_id`, `replace_reason`                                                                   | The earlier report and why it was replaced. Both or neither                      |
| `heading_row`, `name_column`, `email_column`, `registrant_column`, `joined_column`, `left_column` | How the file was read: the row and names of its headings                         |
| `day_order`, `time_zone`                                                                          | How its dates were read: year, day or month first, and the zone                  |
| `left_out`, `left_out_reason`                                                                     | How many rows had a problem, and why they may stay out                           |

### `attendance_entry`

One join as reported. Only who it belongs to can change, and only through `attendance_review`. Serves EDU-06.

| Column                                                       | Meaning                                                                                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `id`, `import_id`, `event_id`, `row_number`                  | Keys. The row number is the one in the file                                                     |
| `reported_name`, `reported_email`, `reported_registrant_id`  | **P** As reported                                                                               |
| `joined_at`, `left_at`                                       | One join. Repeat joins are separate rows                                                        |
| `registration_id`, `set_aside`, `matched_by`, `match_reason` | A copy of the newest answer: a registration, or why there is none. Empty while it waits for one |

### `attendance_review`

Every answer to "who does this row belong to?". Append-only, the newest counts. Serves EDU-06.

| Column                               | Meaning                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `id`, `entry_id`, `event_id`         | Keys                                                                                |
| `outcome`, `registration_id`         | matched, with the registration, or not_registered, not_a_person or repeat           |
| `basis`                              | registrant or email when the portal found an exact match, else person               |
| `reason`, `decided_by`, `decided_at` | Why, who and when. For an exact match: who added the report or asked for the search |

### `eligibility_exception`

A request to let someone qualify who attended too short. The approver of the list decides. It belongs to one report. Never deleted. Serves EDU-07.

| Column                                           | Meaning                                    |
| ------------------------------------------------ | ------------------------------------------ |
| `id`, `registration_id`, `event_id`, `import_id` | Keys, and the report it was about          |
| `reason`, `asked_by`, `asked_at`                 | Why, who and when                          |
| `withdrawn_at`                                   | When it was taken back. One open at a time |

### `eligibility_decision`

Append-only. The newest counts. Serves EDU-07.

| Column                                | Meaning                                                      |
| ------------------------------------- | ------------------------------------------------------------ |
| `id`, `registration_id`, `batch_id`   | Keys. The list it was made for. Empty only before P28        |
| `seconds_attended`                    | The time that counts. The minutes are this, never rounded up |
| `minutes_attended`, `minimum_minutes` | The facts and the event's rule                               |
| `outcome`, `reason`                   | eligible, not_eligible or exception, which needs a reason    |
| `decided_by`, `decided_at`            | Who and when                                                 |

### `certificate_batch`

The reviewed list sent for approval. Append-only. While it waits or is approved, nothing that it rests on can change.

| Column                                                | Meaning                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| `id`, `event_id`, `approval_request_id`, `created_at` | Keys and time                                                        |
| `import_id`, `rule_id`                                | The report and the rule that it was made with. Empty only before P28 |
| `template_id`                                         | The design of its certificates. Empty for a list that makes none     |
| `credit_type`, `credit_wording`                       | Credit exactly as authorised. Empty: certificates do not mention it  |
| `credit_authority`, `credit_evidence_id`              | Who authorised it, and the proof. All four or none                   |

### `certificate_batch_item`

| Column                                             | Meaning                                           |
| -------------------------------------------------- | ------------------------------------------------- |
| `id`, `batch_id`, `registration_id`, `decision_id` | A person and the decision that made them eligible |

### `certificate`

One valid certificate per registration. It says exactly what was approved: the database compares every part. Rows from before P29 have no design and no PDF. Serves EDU-08, EDU-09, EDU-11.

| Column                                               | Meaning                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| `id`, `number`                                       | Key and unique number                                                          |
| `registration_id`, `batch_item_id`                   | Who, and the approved list                                                     |
| `recipient_name`                                     | **P** Name printed                                                             |
| `template_id`, `event_title`, `starts_at`, `ends_at` | The design, and the event as printed                                           |
| `minutes_attended`                                   | Only if the design prints it                                                   |
| `credit_type`, `credit_wording`                      | Copied from the approved list. Empty without credit                            |
| `status`, `attempts`, `last_error`                   | waiting, ready or failed; how often it was tried; a code without personal data |
| `issued_at`, `file_id`                               | When, and the PDF once made                                                    |
| `replaces_certificate_id`                            | The revoked certificate this one replaces                                      |
| `revoked_at`, `revoked_by`, `revoke_reason`          | When, who and why. Only through an approved change                             |

### `certificate_change`

A correction or withdrawal that waits for a second person. Append-only. One waits at a time. Serves EDU-09.

| Column                                        | Meaning                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| `id`, `certificate_id`, `approval_request_id` | Keys and the approval                                                    |
| `kind`                                        | correct or withdraw                                                      |
| `recipient_name`, `template_id`               | **P** The name and design of the new certificate. Empty for a withdrawal |
| `created_by`, `created_at`                    | Who and when                                                             |

## Governance

### `minutes`

One meeting, as it was first entered. What counts now, also the title and the day, is in `minutes_version`. Serves GOV-03.

| Column                        | Meaning                                   |
| ----------------------------- | ----------------------------------------- |
| `id`, `reference`             | Key, and the number people use, MIN-00001 |
| `meeting_title`, `meeting_on` | The first title and day                   |
| `created_by`, `created_at`    | Who and when                              |

### `minutes_version`

Every save is a new version. A new version never replaces an approved one.

| Column                               | Meaning                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `id`, `minutes_id`, `version`        | Keys                                                                             |
| `meeting_title`, `meeting_on`        | The title and day of this version                                                |
| `owner_id`                           | Who answers for the minutes. Gives no access                                     |
| `audience`                           | officers (Secretary and President) or board. Counts once the version is approved |
| `file_id`, `change_note`             | The document and what changed                                                    |
| `drafted_by`, `created_at`           | Who and when                                                                     |
| `approval_request_id`, `approved_at` | The approval                                                                     |

### `minutes_attachment`

Papers of one version. The next version gets rows of its own. Never changed. Serves GOV-03.

| Column                                | Meaning                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `id`, `minutes_version_id`, `file_id` | Keys. A file belongs to one meeting                                                         |
| `label`                               | Its name on the page                                                                        |
| `is_private`                          | True: only for the Secretary and the President, also when the minutes are open to the Board |
| `created_at`                          | When                                                                                        |

### `minutes_closure`

Ends what the Board may read of one approved version. Append-only; only a new approved version opens the meeting again.

| Column                             | Meaning                    |
| ---------------------------------- | -------------------------- |
| `id`, `minutes_version_id`         | Keys. One for each version |
| `reason`, `closed_by`, `closed_at` | Why, who and when          |

### `decision`

Append-only register. A change is a new version. Serves GOV-04.

| Column                                        | Meaning                                                        |
| --------------------------------------------- | -------------------------------------------------------------- |
| `id`, `reference`, `version`, `supersedes_id` | Keys, the number people use, DEC-00001, and the version before |
| `summary`, `decided_on`, `minutes_version_id` | What, when and the approved minutes it comes from              |
| `owner_id`, `due_on`, `status`                | Who acts, by when, and open, in_progress, done or superseded   |
| `change_note`                                 | Why this version differs from the one before                   |
| `recorded_by`, `recorded_at`                  | Who and when                                                   |

### `decision_link`

Joins a decision to one answered approval in Membership, Finance or Education. It changes neither.

| Column                                         | Meaning                                                 |
| ---------------------------------------------- | ------------------------------------------------------- |
| `id`, `decision_id`                            | Keys                                                    |
| `application_change_id`, `approval_request_id` | The approval: exactly one of the two                    |
| `note`                                         | Words for the staff of that record. No private evidence |
| `linked_by`, `linked_at`                       | Who and when                                            |
| `ended_at`, `ended_by`, `end_reason`           | When it was taken off, by whom and why. The row stays   |

## Member communication

### `member_notice`

One message about membership from the chapter to many members. The words are frozen when it is sent for approval. Who got it and who read it
is in `notification`. Never deleted. Serves GOV-02, MEM-12. See [decision 36](decisions/0036-board-totals-notices-and-resources.md).

| Column                                       | Meaning                                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `id`, `status`                               | Key, and draft, waiting, scheduled, sent, rehearsed (all steps done, nothing sent) or cancelled |
| `title`, `body`                              | The words. Only the title goes in the portal list; the email says that a notice waits           |
| `audience`                                   | Chapter statuses: active, lapsed, pending. Never suspended or closed                            |
| `send_on`, `remind_on`                       | Days in Lagos. No first day means on approval. No reminder day means no reminder                |
| `drafted_by`, `editors`                      | Who began it, and everyone who worked on it. None of them can approve it                        |
| `created_at`, `updated_at`                   | When it was made, and when it last changed                                                      |
| `approval_request_id`                        | The approval it waits for or has                                                                |
| `expected_count`                             | How many people it would reach when it was sent for approval                                    |
| `stopped_count`                              | How many it would have reached when it was stopped for having grown too much                    |
| `settled_at`, `sent_count`, `left_out_count` | When it went out or was cancelled, how many it reached and how many had no confirmed account    |
| `reminded_at`, `reminder_count`              | The one reminder, and to how many who had not opened it                                         |
| `cancelled_by`, `cancel_reason`              | Who stopped it and why                                                                          |

### `member_resource`

A document or web page for current members. Members see it only after somebody else approved it. Never deleted. Serves MEM-19.

| Column                                      | Meaning                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `id`, `approval_request_id`                 | Key, and the approval it waits for or has                                                       |
| `title`, `description`                      | What members read about it                                                                      |
| `url`, `file_id`                            | A web address or a private PDF: exactly one of the two                                          |
| `added_by`, `added_as`                      | Who added it, and as membership_director or membership_support. This decides who may approve it |
| `created_at`, `published_at`                | When it was added, and when members could first open it                                         |
| `removed_at`, `removed_by`, `remove_reason` | When it was taken away from members, by whom and why                                            |

## Website

The words, lists and added pictures of the public website. The leaders, slides and pictures can show people, who agreed to it. See [decision 50](decisions/0050-editing-the-pages.md) and [decision 51](decisions/0051-lists-and-pictures.md).

### `website_draft`

The words of a page, list, article or album that visitors do not see yet, one row for each. When they are published or thrown away the row stays, with empty words.

| Column                 | Meaning                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `page`                 | Key: the name of the page or list, or `article:` or `album:` with its address. A new one has `new-` and a number until it is published |
| `copy`                 | New with each save. A window with an older one cannot save                                                                             |
| `words`                | Each place of the page with its text, or the groups and entries of a list. Checked by the server before it comes here                  |
| `saved_by`, `saved_at` | Who and when                                                                                                                           |

### `website_version`

Append-only. Every published version of a page, list, article or album. Visitors read the newest.

| Column                       | Meaning                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `id`, `page`, `version`      | Key, page, and its number from 1                                                                   |
| `words`                      | Each place of the page with its text. Empty (`{}`): the article or album was taken off the website |
| `note`                       | What changed, if the person said so. Always there when it was taken off                            |
| `published_by`, `created_at` | Who and when                                                                                       |

### `page_view`

How often each public page was opened. One row for each day, page, kind of device and kind of source, and nothing about a visitor. Only the number
can change, and no row can be deleted. Filled only while `PAGE_VIEWS_MODE` is open. See [decision 56](decisions/0056-counting-page-views.md).

| Column   | Meaning                                                                           |
| -------- | --------------------------------------------------------------------------------- |
| `day`    | In Lagos. The first one in the table is the day on which counting began           |
| `page`   | The address, such as `/about`, without anything behind a question mark            |
| `device` | `phone` or `computer`. A tablet counts as a computer                              |
| `source` | `search`, `social`, `other`, `direct`, or `site` for another page of this website |
| `views`  | How many times                                                                    |

### `website_picture`

What the website says about a picture that the super admin added. The file, who added it, its check and its erasure are in `stored_file`. The row is never deleted. The app may change only the description and the size.

| Column            | Meaning                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `id`              | Key. Pages, lists and the address of the picture use it                                     |
| `file_id`         | The `stored_file`, one for each picture                                                     |
| `description`     | What it shows, for people who cannot see it. 1 to 300 characters                            |
| `agreed_at`       | When the person who added it confirmed that the people in it agree, or that nobody is in it |
| `width`, `height` | Of the checked file, in pixels. Empty until the check is over                               |
| `created_at`      | When it was added                                                                           |

## Views

Worked out each time they are read, so they cannot go out of date.

| View                 | Meaning                                                                              |
| -------------------- | ------------------------------------------------------------------------------------ |
| `invoice_balance`    | What each invoice still owes                                                         |
| `payout_line_check`  | What each payout line agrees with, by the provider's own reference, and what differs |
| `payment_settlement` | Whether a payment reached the bank: in_bank, paid_out, differs or not_paid_out       |

## Rules the database enforces

These hold even if a screen or job has a mistake. The app cannot delete anything except in the sign-in library's own tables.

| Record              | Allowed steps                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chapter status      | pending to active or closed; active to lapsed, suspended or closed; lapsed to active or closed; suspended to active or closed                                                                                                                                                                                                                                         |
| Application         | draft to submitted or withdrawn; submitted to information_requested, approved, declined or withdrawn; information_requested to submitted, declined or withdrawn                                                                                                                                                                                                       |
| Fee schedule        | draft to approved to retired. An approved one can only be shortened. Two in force never price the same fee on the same day                                                                                                                                                                                                                                            |
| Invoice             | draft to issued to void, or draft to void. Never void while money or an online payment attempt is on it. Once all the money went back, it can be                                                                                                                                                                                                                      |
| Refund              | asked, approved, then recorded as made, or stopped. A chargeback or reversal is recorded when it is approved                                                                                                                                                                                                                                                          |
| Instalments         | asked, approved, ended. An attempt to pay a part needs one in force                                                                                                                                                                                                                                                                                                   |
| Held notice         | held to resolved only through an approved correction or closure                                                                                                                                                                                                                                                                                                       |
| Activation          | pending to active only together with an activation: approved application, evidence that still fits the tier, dues fully settled                                                                                                                                                                                                                                       |
| Event               | draft to published to completed; draft or published to cancelled. Never published without a number of places, or approved by its drafter                                                                                                                                                                                                                              |
| Event change        | waiting to applied, returned or withdrawn. Published details change only through an approved change                                                                                                                                                                                                                                                                   |
| Registration        | registered to cancelled. Registering again is a new row                                                                                                                                                                                                                                                                                                               |
| Certificate         | valid to revoked                                                                                                                                                                                                                                                                                                                                                      |
| Minutes             | draft to waiting to approved, returned or withdrawn. Only the newest version can be sent; never approved by someone who drafted any version                                                                                                                                                                                                                           |
| Decision            | only from approved minutes. A version is never changed; the next one follows it                                                                                                                                                                                                                                                                                       |
| Member notice       | draft to waiting to scheduled to sent (or rehearsed where sending is off). Waiting goes back to draft when returned or withdrawn, scheduled when many more people would get it. A draft or scheduled one can be cancelled. Words, audience and days change only in a draft; never approved by anyone who worked on it. No message to members exists before it is sent |
| Member resource     | asked to published, returned or withdrawn; published to removed. Published only after somebody else approved it and its file was checked                                                                                                                                                                                                                              |
| Papers of a meeting | never removed, until a retention rule is approved (D14)                                                                                                                                                                                                                                                                                                               |

Handover: asked, approved, then done on its day, or returned, withdrawn or cancelled. Two people of two offices agree, neither of them leaving
or coming in. The old role must have ended before the new one counts, and somebody who can authorise access must remain. Support access runs only
after an approval and never longer than two hours.

Chapter and application steps are a draft until D03, D10 and D28 are decided. Content is frozen when sent for approval. The
steps that belong in one transaction are in [contracts](contracts.md#transactions).

## Not here yet

| Record                                                                 | Step     |
| ---------------------------------------------------------------------- | -------- |
| Global report and Master List holding areas (MEM-07, MIG-01 to MIG-06) | P12, P23 |

## Sources of truth

The authoritative source for Global status is ICF Global's report. The portal is authoritative for Chapter membership,
invoices, allocations and approvals. The bank and gateway are authoritative for whether money moved.
