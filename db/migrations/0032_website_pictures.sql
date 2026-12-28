CREATE TABLE "website_picture" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_id" uuid NOT NULL,
	"description" text NOT NULL,
	"agreed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "website_picture_file_id_unique" UNIQUE("file_id"),
	CONSTRAINT "website_picture_description" CHECK (length("website_picture"."description") between 1 and 300),
	CONSTRAINT "website_picture_size" CHECK (("website_picture"."width" is null) = ("website_picture"."height" is null) and "website_picture"."width" > 0 and "website_picture"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "website_draft" DROP CONSTRAINT "website_draft_page";--> statement-breakpoint
ALTER TABLE "website_version" DROP CONSTRAINT "website_version_page";--> statement-breakpoint
ALTER TABLE "website_picture" ADD CONSTRAINT "website_picture_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image', 'attendance_report', 'certificate_signature', 'credit_evidence', 'handover_evidence', 'member_resource', 'website_picture'));--> statement-breakpoint
ALTER TABLE "website_draft" ADD CONSTRAINT "website_draft_page" CHECK ("website_draft"."page" ~ '^[a-zA-Z]{1,40}(:[a-z0-9-]{1,120})?$');--> statement-breakpoint
ALTER TABLE "website_version" ADD CONSTRAINT "website_version_page" CHECK ("website_version"."page" ~ '^[a-zA-Z]{1,40}(:[a-z0-9-]{1,120})?$');