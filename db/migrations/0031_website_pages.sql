CREATE TABLE "website_draft" (
	"page" text PRIMARY KEY NOT NULL,
	"copy" uuid DEFAULT gen_random_uuid() NOT NULL,
	"words" jsonb NOT NULL,
	"saved_by" text NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "website_draft_page" CHECK ("website_draft"."page" ~ '^[a-zA-Z]{1,40}$'),
	CONSTRAINT "website_draft_words" CHECK (jsonb_typeof("website_draft"."words") = 'object' and octet_length("website_draft"."words"::text) <= 400000)
);
--> statement-breakpoint
CREATE TABLE "website_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page" text NOT NULL,
	"version" integer NOT NULL,
	"words" jsonb NOT NULL,
	"note" text,
	"published_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "website_version_number" UNIQUE("page","version"),
	CONSTRAINT "website_version_positive" CHECK ("website_version"."version" > 0),
	CONSTRAINT "website_version_page" CHECK ("website_version"."page" ~ '^[a-zA-Z]{1,40}$'),
	CONSTRAINT "website_version_words" CHECK (jsonb_typeof("website_version"."words") = 'object' and octet_length("website_version"."words"::text) <= 400000),
	CONSTRAINT "website_version_note" CHECK (length("website_version"."note") <= 200)
);
--> statement-breakpoint
ALTER TABLE "website_draft" ADD CONSTRAINT "website_draft_saved_by_user_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_version" ADD CONSTRAINT "website_version_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint

-- Hand-written rules. A published version stays as it was: the shared function from migration 0003 refuses every change.

CREATE TRIGGER website_version_no_change BEFORE UPDATE OR DELETE ON website_version
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER website_version_no_truncate BEFORE TRUNCATE ON website_version
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
