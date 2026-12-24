CREATE TABLE "approval_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"decided_by" text NOT NULL,
	"acting_role" text NOT NULL,
	"decision" text NOT NULL,
	"reason" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "approval_decision_one_per_person" UNIQUE("request_id","decided_by"),
	CONSTRAINT "approval_decision_one_per_role" UNIQUE("request_id","acting_role"),
	CONSTRAINT "approval_decision_role" CHECK ("approval_decision"."acting_role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin')),
	CONSTRAINT "approval_decision_value" CHECK ("approval_decision"."decision" in ('approved', 'returned'))
);
--> statement-breakpoint
CREATE TABLE "approval_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"required_approvals" smallint NOT NULL,
	"requested_by" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes')),
	CONSTRAINT "approval_request_required" CHECK ("approval_request"."required_approvals" in (1, 2)),
	CONSTRAINT "approval_request_match_needs_two" CHECK ("approval_request"."kind" <> 'payment_match' or "approval_request"."required_approvals" = 2)
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dedupe_key" text NOT NULL,
	"kind" text NOT NULL,
	"recipient_user_id" text,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "notification_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "notification_status" CHECK ("notification"."status" in ('queued', 'sent', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "stored_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"sha256" text NOT NULL,
	"scan_status" text DEFAULT 'pending' NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"remove_reason" text,
	CONSTRAINT "stored_file_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "stored_file_scan_status" CHECK ("stored_file"."scan_status" in ('pending', 'clean', 'rejected')),
	CONSTRAINT "stored_file_size" CHECK ("stored_file"."byte_size" > 0),
	CONSTRAINT "stored_file_sha256" CHECK ("stored_file"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "stored_file_removal" CHECK (("stored_file"."removed_at" is null) = ("stored_file"."remove_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "affiliation_claim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"global_id" text,
	"credential" text,
	"valid_until" date,
	"submitted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "affiliation_claim_not_empty" CHECK (num_nonnulls("affiliation_claim"."global_id", "affiliation_claim"."credential") > 0)
);
--> statement-breakpoint
CREATE TABLE "chapter_status_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"reason" text NOT NULL,
	"actor_id" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chapter_status_change_allowed" CHECK ((coalesce("chapter_status_change"."from_status", ''), "chapter_status_change"."to_status") in (('', 'pending'), ('', 'active'), ('', 'lapsed'), ('', 'suspended'), ('', 'closed'), ('pending', 'active'), ('pending', 'closed'), ('active', 'lapsed'), ('active', 'suspended'), ('active', 'closed'), ('lapsed', 'active'), ('lapsed', 'closed'), ('suspended', 'active'), ('suspended', 'closed')))
);
--> statement-breakpoint
CREATE TABLE "global_status_check" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"status" text NOT NULL,
	"valid_until" date,
	"source" text NOT NULL,
	"report_date" date,
	"recorded_by" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "global_status_check_status" CHECK ("global_status_check"."status" in ('not_claimed', 'claimed', 'valid', 'expired', 'unclear'))
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"chapter_id" text,
	"full_name" text NOT NULL,
	"contact_email" text,
	"chapter_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "member_chapter_id_unique" UNIQUE("chapter_id"),
	CONSTRAINT "member_chapter_status" CHECK ("member"."chapter_status" in ('pending', 'active', 'lapsed', 'suspended', 'closed')),
	CONSTRAINT "member_active_has_chapter_id" CHECK ("member"."chapter_status" <> 'active' or "member"."chapter_id" is not null),
	CONSTRAINT "member_chapter_id_trimmed" CHECK ("member"."chapter_id" <> '' and "member"."chapter_id" = btrim("member"."chapter_id"))
);
--> statement-breakpoint
CREATE TABLE "member_profile" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"phone" text,
	"city" text,
	"country" text,
	"biography" text,
	"coaching_niche" text,
	"linkedin_url" text,
	"birthday" date,
	"photo_file_id" uuid,
	"show_in_directory" boolean DEFAULT false NOT NULL,
	"show_email" boolean DEFAULT false NOT NULL,
	"show_phone" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verified_credential" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"verified_by" text NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text,
	"credential" text NOT NULL,
	"valid_until" date,
	CONSTRAINT "verified_credential_end" CHECK (("verified_credential"."ended_at" is null) = ("verified_credential"."end_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "verified_global_id" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"verified_by" text NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text,
	"global_id" text NOT NULL,
	CONSTRAINT "verified_global_id_normal_form" CHECK ("verified_global_id"."global_id" <> '' and "verified_global_id"."global_id" = upper(btrim("verified_global_id"."global_id"))),
	CONSTRAINT "verified_global_id_end" CHECK (("verified_global_id"."ended_at" is null) = ("verified_global_id"."end_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "application" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"applicant_user_id" text NOT NULL,
	"member_id" uuid,
	"status" text DEFAULT 'draft' NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_reference_unique" UNIQUE("reference"),
	CONSTRAINT "application_status" CHECK ("application"."status" in ('draft', 'submitted', 'information_requested', 'approved', 'declined', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "application_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"from_status" text NOT NULL,
	"to_status" text NOT NULL,
	"actor_id" text NOT NULL,
	"reason" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_change_allowed" CHECK ((coalesce("application_change"."from_status", ''), "application_change"."to_status") in (('draft', 'submitted'), ('draft', 'withdrawn'), ('submitted', 'information_requested'), ('submitted', 'approved'), ('submitted', 'declined'), ('submitted', 'withdrawn'), ('information_requested', 'submitted'), ('information_requested', 'declined'), ('information_requested', 'withdrawn'))),
	CONSTRAINT "application_change_reason" CHECK ("application_change"."to_status" not in ('information_requested', 'approved', 'declined') or "application_change"."reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "application_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"submitted_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_evidence_file_id_unique" UNIQUE("file_id")
);
--> statement-breakpoint
CREATE TABLE "evidence_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"evidence_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"reason" text NOT NULL,
	"reviewed_by" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_review_outcome" CHECK ("evidence_review"."outcome" in ('accepted', 'rejected', 'unclear'))
);
--> statement-breakpoint
CREATE TABLE "membership_term" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"tier_code" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_early_on" date,
	"end_reason" text,
	CONSTRAINT "membership_term_period" CHECK ("membership_term"."ends_on" >= "membership_term"."starts_on"),
	CONSTRAINT "membership_term_early_end" CHECK (("membership_term"."ended_early_on" is null) = ("membership_term"."end_reason" is null) and ("membership_term"."ended_early_on" is null or "membership_term"."ended_early_on" between "membership_term"."starts_on" and "membership_term"."ends_on"))
);
--> statement-breakpoint
CREATE TABLE "adjustment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"kind" text NOT NULL,
	"payment_id" uuid,
	"invoice_id" uuid,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"reason" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"external_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"posted_at" timestamp with time zone,
	"posted_by" text,
	CONSTRAINT "adjustment_reference_unique" UNIQUE("reference"),
	CONSTRAINT "adjustment_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "adjustment_external_reference_unique" UNIQUE("external_reference"),
	CONSTRAINT "adjustment_kind" CHECK ("adjustment"."kind" in ('refund', 'chargeback', 'reversal', 'exemption')),
	CONSTRAINT "adjustment_amount" CHECK ("adjustment"."amount_minor" > 0),
	CONSTRAINT "adjustment_target" CHECK (("adjustment"."kind" = 'exemption' and "adjustment"."invoice_id" is not null and "adjustment"."payment_id" is null) or ("adjustment"."kind" <> 'exemption' and "adjustment"."payment_id" is not null and "adjustment"."invoice_id" is null))
);
--> statement-breakpoint
CREATE TABLE "allocation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"reversal_of_id" uuid,
	"adjustment_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocation_reversal_of_id_unique" UNIQUE("reversal_of_id"),
	CONSTRAINT "allocation_direction" CHECK (("allocation"."amount_minor" > 0 and num_nonnulls("allocation"."reversal_of_id", "allocation"."adjustment_id") = 0) or ("allocation"."amount_minor" < 0 and num_nonnulls("allocation"."reversal_of_id", "allocation"."adjustment_id") = 2))
);
--> statement-breakpoint
CREATE TABLE "bank_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"external_key" text NOT NULL,
	"booked_on" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"narration" text NOT NULL,
	"bank_reference" text,
	CONSTRAINT "bank_entry_external_key_unique" UNIQUE("external_key"),
	CONSTRAINT "bank_entry_line" UNIQUE("statement_id","line_number"),
	CONSTRAINT "bank_entry_id_currency" UNIQUE("id","currency"),
	CONSTRAINT "bank_entry_amount" CHECK ("bank_entry"."amount_minor" <> 0)
);
--> statement-breakpoint
CREATE TABLE "bank_statement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_sha256" text NOT NULL,
	"file_id" uuid,
	"account_label" text NOT NULL,
	"currency" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"opening_minor" bigint NOT NULL,
	"closing_minor" bigint NOT NULL,
	"imported_by" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_statement_file_sha256_unique" UNIQUE("file_sha256"),
	CONSTRAINT "bank_statement_id_currency" UNIQUE("id","currency"),
	CONSTRAINT "bank_statement_currency" CHECK ("bank_statement"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "bank_statement_period" CHECK ("bank_statement"."ends_on" >= "bank_statement"."starts_on"),
	CONSTRAINT "bank_statement_sha256" CHECK ("bank_statement"."file_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "fee_rule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schedule_id" uuid NOT NULL,
	"code" text NOT NULL,
	"purpose" text NOT NULL,
	"description" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "fee_rule_code" UNIQUE("schedule_id","code"),
	CONSTRAINT "fee_rule_purpose" CHECK ("fee_rule"."purpose" in ('membership', 'joining', 'renewal', 'event', 'other')),
	CONSTRAINT "fee_rule_amount" CHECK ("fee_rule"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fee_schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"currency" text NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"status" text DEFAULT 'draft' NOT NULL,
	"drafted_by" text NOT NULL,
	"approval_request_id" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_schedule_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "fee_schedule_version" UNIQUE("name","version"),
	CONSTRAINT "fee_schedule_currency" CHECK ("fee_schedule"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "fee_schedule_status" CHECK ("fee_schedule"."status" in ('draft', 'approved', 'retired')),
	CONSTRAINT "fee_schedule_period" CHECK ("fee_schedule"."effective_to" is null or "fee_schedule"."effective_to" >= "fee_schedule"."effective_from"),
	CONSTRAINT "fee_schedule_approved" CHECK (("fee_schedule"."status" = 'draft') = ("fee_schedule"."approved_at" is null))
);
--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"member_id" uuid NOT NULL,
	"payer_id" uuid,
	"fee_schedule_id" uuid,
	"currency" text NOT NULL,
	"total_minor" bigint NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"period_label" text,
	"term_starts_on" date,
	"term_ends_on" date,
	"due_on" date,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"issued_at" timestamp with time zone,
	"issued_by" text,
	"voided_at" timestamp with time zone,
	"voided_by" text,
	"void_reason" text,
	"replaces_invoice_id" uuid,
	CONSTRAINT "invoice_reference_unique" UNIQUE("reference"),
	CONSTRAINT "invoice_replaces_invoice_id_unique" UNIQUE("replaces_invoice_id"),
	CONSTRAINT "invoice_id_currency" UNIQUE("id","currency"),
	CONSTRAINT "invoice_currency" CHECK ("invoice"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "invoice_status" CHECK ("invoice"."status" in ('draft', 'issued', 'void')),
	CONSTRAINT "invoice_total" CHECK ("invoice"."total_minor" > 0),
	CONSTRAINT "invoice_term" CHECK ("invoice"."term_ends_on" >= "invoice"."term_starts_on"),
	CONSTRAINT "invoice_issued" CHECK ("invoice"."status" <> 'issued' or "invoice"."issued_at" is not null),
	CONSTRAINT "invoice_voided" CHECK (("invoice"."status" = 'void') = ("invoice"."voided_at" is not null) and ("invoice"."voided_at" is null) = ("invoice"."void_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "invoice_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"purpose" text NOT NULL,
	"fee_rule_id" uuid,
	"description" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_minor" bigint NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "invoice_line_position" UNIQUE("invoice_id","position"),
	CONSTRAINT "invoice_line_purpose" CHECK ("invoice_line"."purpose" in ('membership', 'joining', 'renewal', 'event', 'other')),
	CONSTRAINT "invoice_line_quantity" CHECK ("invoice_line"."quantity" > 0),
	CONSTRAINT "invoice_line_amount" CHECK ("invoice_line"."unit_minor" >= 0 and "invoice_line"."amount_minor" = "invoice_line"."quantity" * "invoice_line"."unit_minor")
);
--> statement-breakpoint
CREATE TABLE "payer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payer_member_id_unique" UNIQUE("member_id"),
	CONSTRAINT "payer_kind" CHECK ("payer"."kind" in ('person', 'organisation'))
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"channel" text NOT NULL,
	"provider" text NOT NULL,
	"external_reference" text NOT NULL,
	"attempt_id" uuid,
	"bank_entry_id" uuid,
	"match_id" uuid,
	"payer_id" uuid,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_reference_unique" UNIQUE("reference"),
	CONSTRAINT "payment_attempt_id_unique" UNIQUE("attempt_id"),
	CONSTRAINT "payment_bank_entry_id_unique" UNIQUE("bank_entry_id"),
	CONSTRAINT "payment_match_id_unique" UNIQUE("match_id"),
	CONSTRAINT "payment_external_reference" UNIQUE("provider","external_reference"),
	CONSTRAINT "payment_id_currency" UNIQUE("id","currency"),
	CONSTRAINT "payment_currency" CHECK ("payment"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "payment_amount" CHECK ("payment"."amount_minor" > 0),
	CONSTRAINT "payment_channel" CHECK (("payment"."channel" = 'gateway' and "payment"."attempt_id" is not null and "payment"."bank_entry_id" is null and "payment"."match_id" is null) or ("payment"."channel" = 'bank_transfer' and "payment"."bank_entry_id" is not null and "payment"."attempt_id" is null))
);
--> statement-breakpoint
CREATE TABLE "payment_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"provider_reference" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "payment_attempt_reference" UNIQUE("provider","provider_reference"),
	CONSTRAINT "payment_attempt_status" CHECK ("payment_attempt"."status" in ('started', 'pending', 'verified', 'failed', 'mismatched')),
	CONSTRAINT "payment_attempt_amount" CHECK ("payment_attempt"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_match" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_entry_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_match_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "payment_match_id_currency" UNIQUE("id","currency")
);
--> statement-breakpoint
CREATE TABLE "payment_match_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	CONSTRAINT "payment_match_line_invoice" UNIQUE("match_id","invoice_id"),
	CONSTRAINT "payment_match_line_amount" CHECK ("payment_match_line"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "provider_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"event_key" text NOT NULL,
	"kind" text NOT NULL,
	"provider_reference" text,
	"outcome" text DEFAULT 'received' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "provider_event_key" UNIQUE("provider","event_key"),
	CONSTRAINT "provider_event_outcome" CHECK ("provider_event"."outcome" in ('received', 'posted', 'ignored', 'held'))
);
--> statement-breakpoint
CREATE TABLE "receipt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"allocation_id" uuid NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"file_id" uuid,
	CONSTRAINT "receipt_reference_unique" UNIQUE("reference"),
	CONSTRAINT "receipt_allocation_id_unique" UNIQUE("allocation_id")
);
--> statement-breakpoint
CREATE TABLE "settlement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"provider_reference" text NOT NULL,
	"currency" text NOT NULL,
	"gross_minor" bigint NOT NULL,
	"deduction_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	"settled_on" date NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"bank_entry_id" uuid,
	"reconciled_at" timestamp with time zone,
	"reconciled_by" text,
	CONSTRAINT "settlement_bank_entry_id_unique" UNIQUE("bank_entry_id"),
	CONSTRAINT "settlement_reference" UNIQUE("provider","provider_reference"),
	CONSTRAINT "settlement_id_currency" UNIQUE("id","currency"),
	CONSTRAINT "settlement_currency" CHECK ("settlement"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "settlement_net" CHECK ("settlement"."net_minor" = "settlement"."gross_minor" - "settlement"."deduction_minor"),
	CONSTRAINT "settlement_reconciled" CHECK (num_nonnulls("settlement"."bank_entry_id", "settlement"."reconciled_at", "settlement"."reconciled_by") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "settlement_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"settlement_id" uuid NOT NULL,
	"provider_reference" text NOT NULL,
	"payment_id" uuid,
	"currency" text NOT NULL,
	"gross_minor" bigint NOT NULL,
	"deduction_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	CONSTRAINT "settlement_line_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "settlement_line_reference" UNIQUE("settlement_id","provider_reference"),
	CONSTRAINT "settlement_line_net" CHECK ("settlement_line"."net_minor" = "settlement_line"."gross_minor" - "settlement_line"."deduction_minor")
);
--> statement-breakpoint
CREATE TABLE "attendance_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"reported_name" text,
	"reported_email" text,
	"joined_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone NOT NULL,
	"registration_id" uuid,
	"matched_by" text,
	"match_reason" text,
	CONSTRAINT "attendance_entry_row" UNIQUE("import_id","row_number"),
	CONSTRAINT "attendance_entry_period" CHECK ("attendance_entry"."left_at" >= "attendance_entry"."joined_at"),
	CONSTRAINT "attendance_entry_match_reason" CHECK (("attendance_entry"."registration_id" is null) = ("attendance_entry"."match_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "attendance_import" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"source" text NOT NULL,
	"content_sha256" text NOT NULL,
	"file_id" uuid,
	"imported_by" text,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_import_id_event" UNIQUE("id","event_id"),
	CONSTRAINT "attendance_import_content" UNIQUE("event_id","content_sha256"),
	CONSTRAINT "attendance_import_source" CHECK ("attendance_import"."source" in ('csv', 'zoom')),
	CONSTRAINT "attendance_import_sha256" CHECK ("attendance_import"."content_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "certificate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"registration_id" uuid NOT NULL,
	"batch_item_id" uuid NOT NULL,
	"recipient_name" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"file_id" uuid,
	"replaces_certificate_id" uuid,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"revoke_reason" text,
	CONSTRAINT "certificate_number_unique" UNIQUE("number"),
	CONSTRAINT "certificate_batch_item_id_unique" UNIQUE("batch_item_id"),
	CONSTRAINT "certificate_replaces_certificate_id_unique" UNIQUE("replaces_certificate_id"),
	CONSTRAINT "certificate_revoked" CHECK (num_nonnulls("certificate"."revoked_at", "certificate"."revoked_by", "certificate"."revoke_reason") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "certificate_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_batch_approval_request_id_unique" UNIQUE("approval_request_id")
);
--> statement-breakpoint
CREATE TABLE "certificate_batch_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"decision_id" uuid NOT NULL,
	CONSTRAINT "certificate_batch_item_once" UNIQUE("batch_id","registration_id"),
	CONSTRAINT "certificate_batch_item_id_registration" UNIQUE("id","registration_id")
);
--> statement-breakpoint
CREATE TABLE "eligibility_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"registration_id" uuid NOT NULL,
	"minutes_attended" integer NOT NULL,
	"minimum_minutes" integer NOT NULL,
	"outcome" text NOT NULL,
	"reason" text,
	"decided_by" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "eligibility_decision_id_registration" UNIQUE("id","registration_id"),
	CONSTRAINT "eligibility_decision_outcome" CHECK ("eligibility_decision"."outcome" in ('eligible', 'not_eligible', 'exception')),
	CONSTRAINT "eligibility_decision_minutes" CHECK ("eligibility_decision"."minutes_attended" >= 0 and "eligibility_decision"."minimum_minutes" > 0),
	CONSTRAINT "eligibility_decision_rule" CHECK (("eligibility_decision"."outcome" = 'eligible') = ("eligibility_decision"."minutes_attended" >= "eligibility_decision"."minimum_minutes")),
	CONSTRAINT "eligibility_decision_reason" CHECK ("eligibility_decision"."outcome" <> 'exception' or "eligibility_decision"."reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"host_name" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"time_zone" text NOT NULL,
	"capacity" integer,
	"visibility" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"attendance_minimum_minutes" integer,
	"credit_statement" text,
	"credit_authorised_by" text,
	"zoom_meeting_id" text,
	"approval_request_id" uuid,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	CONSTRAINT "event_zoom_meeting_id_unique" UNIQUE("zoom_meeting_id"),
	CONSTRAINT "event_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "event_visibility" CHECK ("event"."visibility" in ('public', 'members', 'invited')),
	CONSTRAINT "event_status" CHECK ("event"."status" in ('draft', 'published', 'cancelled', 'completed')),
	CONSTRAINT "event_period" CHECK ("event"."ends_at" > "event"."starts_at"),
	CONSTRAINT "event_capacity" CHECK ("event"."capacity" > 0),
	CONSTRAINT "event_minimum" CHECK ("event"."attendance_minimum_minutes" > 0),
	CONSTRAINT "event_credit_authorised" CHECK (("event"."credit_statement" is null) = ("event"."credit_authorised_by" is null)),
	CONSTRAINT "event_published" CHECK ("event"."status" not in ('published', 'completed') or num_nonnulls("event"."published_at", "event"."visibility", "event"."approval_request_id") = 3),
	CONSTRAINT "event_cancelled" CHECK (("event"."status" = 'cancelled') = ("event"."cancelled_at" is not null) and ("event"."cancelled_at" is null) = ("event"."cancel_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "registration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"member_id" uuid,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'registered' NOT NULL,
	"provider_registrant_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "registration_id_event" UNIQUE("id","event_id"),
	CONSTRAINT "registration_provider" UNIQUE("event_id","provider_registrant_id"),
	CONSTRAINT "registration_status" CHECK ("registration"."status" in ('registered', 'cancelled')),
	CONSTRAINT "registration_cancelled" CHECK (("registration"."status" = 'cancelled') = ("registration"."cancelled_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"summary" text NOT NULL,
	"decided_on" date NOT NULL,
	"owner_id" text,
	"due_on" date,
	"status" text DEFAULT 'open' NOT NULL,
	"minutes_version_id" uuid,
	"supersedes_id" uuid,
	"recorded_by" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decision_supersedes_id_unique" UNIQUE("supersedes_id"),
	CONSTRAINT "decision_version" UNIQUE("reference","version"),
	CONSTRAINT "decision_status" CHECK ("decision"."status" in ('open', 'in_progress', 'done', 'superseded')),
	CONSTRAINT "decision_first_version" CHECK (("decision"."version" = 1) = ("decision"."supersedes_id" is null))
);
--> statement-breakpoint
CREATE TABLE "minutes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"meeting_title" text NOT NULL,
	"meeting_on" date NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "minutes_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "minutes_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"minutes_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"file_id" uuid NOT NULL,
	"change_note" text,
	"drafted_by" text NOT NULL,
	"approval_request_id" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "minutes_version_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "minutes_version_number" UNIQUE("minutes_id","version"),
	CONSTRAINT "minutes_version_positive" CHECK ("minutes_version"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "approval_decision" ADD CONSTRAINT "approval_decision_request_id_approval_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_decision" ADD CONSTRAINT "approval_decision_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_user_id_user_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliation_claim" ADD CONSTRAINT "affiliation_claim_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "affiliation_claim" ADD CONSTRAINT "affiliation_claim_submitted_by_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_status_change" ADD CONSTRAINT "chapter_status_change_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_status_change" ADD CONSTRAINT "chapter_status_change_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "global_status_check" ADD CONSTRAINT "global_status_check_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "global_status_check" ADD CONSTRAINT "global_status_check_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profile" ADD CONSTRAINT "member_profile_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profile" ADD CONSTRAINT "member_profile_photo_file_id_stored_file_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_credential" ADD CONSTRAINT "verified_credential_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_credential" ADD CONSTRAINT "verified_credential_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_credential" ADD CONSTRAINT "verified_credential_verified_by_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_global_id" ADD CONSTRAINT "verified_global_id_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_global_id" ADD CONSTRAINT "verified_global_id_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verified_global_id" ADD CONSTRAINT "verified_global_id_verified_by_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_applicant_user_id_user_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application" ADD CONSTRAINT "application_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_change" ADD CONSTRAINT "application_change_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_change" ADD CONSTRAINT "application_change_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_evidence" ADD CONSTRAINT "application_evidence_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_evidence" ADD CONSTRAINT "application_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_evidence" ADD CONSTRAINT "application_evidence_submitted_by_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_review" ADD CONSTRAINT "evidence_review_evidence_id_application_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."application_evidence"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_review" ADD CONSTRAINT "evidence_review_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_term" ADD CONSTRAINT "membership_term_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_term" ADD CONSTRAINT "membership_term_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_posted_by_user_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_payment_fk" FOREIGN KEY ("payment_id","currency") REFERENCES "public"."payment"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_reversal_of_id_allocation_id_fk" FOREIGN KEY ("reversal_of_id") REFERENCES "public"."allocation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_adjustment_id_adjustment_id_fk" FOREIGN KEY ("adjustment_id") REFERENCES "public"."adjustment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_payment_fk" FOREIGN KEY ("payment_id","currency") REFERENCES "public"."payment"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_entry" ADD CONSTRAINT "bank_entry_statement_fk" FOREIGN KEY ("statement_id","currency") REFERENCES "public"."bank_statement"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_statement" ADD CONSTRAINT "bank_statement_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_statement" ADD CONSTRAINT "bank_statement_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_rule" ADD CONSTRAINT "fee_rule_schedule_id_fee_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."fee_schedule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD CONSTRAINT "fee_schedule_drafted_by_user_id_fk" FOREIGN KEY ("drafted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD CONSTRAINT "fee_schedule_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_payer_id_payer_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_fee_schedule_id_fee_schedule_id_fk" FOREIGN KEY ("fee_schedule_id") REFERENCES "public"."fee_schedule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_voided_by_user_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_replaces_invoice_id_invoice_id_fk" FOREIGN KEY ("replaces_invoice_id") REFERENCES "public"."invoice"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line" ADD CONSTRAINT "invoice_line_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line" ADD CONSTRAINT "invoice_line_fee_rule_id_fee_rule_id_fk" FOREIGN KEY ("fee_rule_id") REFERENCES "public"."fee_rule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payer" ADD CONSTRAINT "payer_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_match_id_payment_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."payment_match"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_payer_id_payer_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_bank_entry_fk" FOREIGN KEY ("bank_entry_id","currency") REFERENCES "public"."bank_entry"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_bank_entry_fk" FOREIGN KEY ("bank_entry_id","currency") REFERENCES "public"."bank_entry"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match_line" ADD CONSTRAINT "payment_match_line_match_fk" FOREIGN KEY ("match_id","currency") REFERENCES "public"."payment_match"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match_line" ADD CONSTRAINT "payment_match_line_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_allocation_id_allocation_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_reconciled_by_user_id_fk" FOREIGN KEY ("reconciled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_bank_entry_fk" FOREIGN KEY ("bank_entry_id","currency") REFERENCES "public"."bank_entry"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_settlement_fk" FOREIGN KEY ("settlement_id","currency") REFERENCES "public"."settlement"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_payment_fk" FOREIGN KEY ("payment_id","currency") REFERENCES "public"."payment"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_matched_by_user_id_fk" FOREIGN KEY ("matched_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_import_fk" FOREIGN KEY ("import_id","event_id") REFERENCES "public"."attendance_import"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_registration_fk" FOREIGN KEY ("registration_id","event_id") REFERENCES "public"."registration"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_replaces_certificate_id_certificate_id_fk" FOREIGN KEY ("replaces_certificate_id") REFERENCES "public"."certificate"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_batch_item_fk" FOREIGN KEY ("batch_item_id","registration_id") REFERENCES "public"."certificate_batch_item"("id","registration_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch_item" ADD CONSTRAINT "certificate_batch_item_batch_id_certificate_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."certificate_batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch_item" ADD CONSTRAINT "certificate_batch_item_decision_fk" FOREIGN KEY ("decision_id","registration_id") REFERENCES "public"."eligibility_decision"("id","registration_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD CONSTRAINT "eligibility_decision_registration_id_registration_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registration"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD CONSTRAINT "eligibility_decision_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_credit_authorised_by_user_id_fk" FOREIGN KEY ("credit_authorised_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_minutes_version_id_minutes_version_id_fk" FOREIGN KEY ("minutes_version_id") REFERENCES "public"."minutes_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_supersedes_id_decision_id_fk" FOREIGN KEY ("supersedes_id") REFERENCES "public"."decision"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes" ADD CONSTRAINT "minutes_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_minutes_id_minutes_id_fk" FOREIGN KEY ("minutes_id") REFERENCES "public"."minutes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_drafted_by_user_id_fk" FOREIGN KEY ("drafted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_target_idx" ON "notification" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "affiliation_claim_member_idx" ON "affiliation_claim" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "chapter_status_change_member_idx" ON "chapter_status_change" USING btree ("member_id","changed_at");--> statement-breakpoint
CREATE INDEX "global_status_check_member_idx" ON "global_status_check" USING btree ("member_id","recorded_at");--> statement-breakpoint
CREATE INDEX "member_contact_email_idx" ON "member" USING btree (lower("contact_email"));--> statement-breakpoint
CREATE UNIQUE INDEX "verified_credential_open" ON "verified_credential" USING btree ("member_id","credential") WHERE "verified_credential"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "verified_global_id_one_member" ON "verified_global_id" USING btree ("global_id") WHERE "verified_global_id"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "verified_global_id_one_per_member" ON "verified_global_id" USING btree ("member_id") WHERE "verified_global_id"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "application_one_open" ON "application" USING btree ("applicant_user_id") WHERE "application"."status" in ('draft', 'submitted', 'information_requested');--> statement-breakpoint
CREATE INDEX "application_status_idx" ON "application" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "application_change_application_idx" ON "application_change" USING btree ("application_id","changed_at");--> statement-breakpoint
CREATE INDEX "application_evidence_application_idx" ON "application_evidence" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "evidence_review_evidence_idx" ON "evidence_review" USING btree ("evidence_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "adjustment_payment_idx" ON "adjustment" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "adjustment_invoice_idx" ON "adjustment" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "allocation_payment_idx" ON "allocation" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "allocation_invoice_idx" ON "allocation" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "invoice_member_idx" ON "invoice" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "payment_attempt_invoice_idx" ON "payment_attempt" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "payment_match_bank_entry_idx" ON "payment_match" USING btree ("bank_entry_id");--> statement-breakpoint
CREATE INDEX "attendance_entry_registration_idx" ON "attendance_entry" USING btree ("registration_id");--> statement-breakpoint
CREATE UNIQUE INDEX "certificate_one_valid" ON "certificate" USING btree ("registration_id") WHERE "certificate"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "eligibility_decision_registration_idx" ON "eligibility_decision" USING btree ("registration_id","decided_at");--> statement-breakpoint
CREATE UNIQUE INDEX "registration_one_per_email" ON "registration" USING btree ("event_id",lower("email")) WHERE "registration"."status" = 'registered';--> statement-breakpoint
CREATE UNIQUE INDEX "registration_one_per_member" ON "registration" USING btree ("event_id","member_id") WHERE "registration"."status" = 'registered';