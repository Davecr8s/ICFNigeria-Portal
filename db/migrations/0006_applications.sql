CREATE TABLE "application_declaration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"statement" text NOT NULL,
	"wording" text NOT NULL,
	"agreed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_declaration_once" UNIQUE("application_id","statement"),
	CONSTRAINT "application_declaration_statement" CHECK ("application_declaration"."statement" in ('accurate', 'privacy_notice', 'global_check'))
);
--> statement-breakpoint
CREATE TABLE "application_match" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"member_id" uuid,
	"other_application_id" uuid,
	"reasons" jsonb NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_match_one" CHECK (num_nonnulls("application_match"."member_id", "application_match"."other_application_id") = 1),
	CONSTRAINT "application_match_not_itself" CHECK ("application_match"."other_application_id" <> "application_match"."application_id")
);
--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "recipient_mailbox" text;--> statement-breakpoint
ALTER TABLE "application_declaration" ADD CONSTRAINT "application_declaration_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_match" ADD CONSTRAINT "application_match_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_match" ADD CONSTRAINT "application_match_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_match" ADD CONSTRAINT "application_match_other_application_id_application_id_fk" FOREIGN KEY ("other_application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_match_application_idx" ON "application_match" USING btree ("application_id");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_mailbox" CHECK ("notification"."recipient_mailbox" in ('membership'));--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_one_recipient" CHECK (num_nonnulls("notification"."recipient_user_id", "notification"."recipient_mailbox") <= 1);--> statement-breakpoint

-- Hand-written from here. History that is never changed, as in 0003.

CREATE TRIGGER application_declaration_no_change BEFORE UPDATE OR DELETE ON "application_declaration"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_declaration_no_truncate BEFORE TRUNCATE ON "application_declaration"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_match_no_change BEFORE UPDATE OR DELETE ON "application_match"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_match_no_truncate BEFORE TRUNCATE ON "application_match"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_application_declaration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  current_status text;
BEGIN
  SELECT status INTO current_status FROM application WHERE id = NEW.application_id FOR UPDATE;
  IF current_status <> 'draft' THEN
    PERFORM refuse('a declaration is made when the application is first sent');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_declaration_check BEFORE INSERT ON "application_declaration"
  FOR EACH ROW EXECUTE FUNCTION check_application_declaration();
