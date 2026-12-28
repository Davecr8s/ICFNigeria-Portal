CREATE TABLE "contact_enquiry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"full_name" text,
	"email" text,
	"phone" text,
	"subject" text,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"erased_at" timestamp with time zone,
	CONSTRAINT "contact_enquiry_category" CHECK ("contact_enquiry"."category" in ('general', 'coaching', 'events', 'partnership', 'media', 'shop', 'other')),
	CONSTRAINT "contact_enquiry_whole" CHECK (num_nonnulls("contact_enquiry"."full_name", "contact_enquiry"."email", "contact_enquiry"."subject", "contact_enquiry"."message") = case when "contact_enquiry"."erased_at" is null then 4 else 0 end),
	CONSTRAINT "contact_enquiry_phone" CHECK ("contact_enquiry"."phone" is null or "contact_enquiry"."erased_at" is null),
	CONSTRAINT "contact_enquiry_size" CHECK (length("contact_enquiry"."subject") <= 120 and length("contact_enquiry"."message") <= 2000 and length("contact_enquiry"."phone") <= 40)
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_mailbox";--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_mailbox" CHECK ("notification"."recipient_mailbox" in ('membership', 'support', 'enquiries'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

CREATE FUNCTION check_contact_enquiry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.erased_at IS NOT NULL OR NEW.erased_at IS NULL THEN
    RAISE EXCEPTION 'an enquiry can only be erased' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER contact_enquiry_check BEFORE UPDATE ON contact_enquiry
  FOR EACH ROW EXECUTE FUNCTION check_contact_enquiry();--> statement-breakpoint
CREATE TRIGGER contact_enquiry_guard BEFORE UPDATE ON contact_enquiry
  FOR EACH ROW EXECUTE FUNCTION guard_row('full_name', 'email', 'phone', 'subject', 'message', 'erased_at?');--> statement-breakpoint
CREATE TRIGGER contact_enquiry_no_delete BEFORE DELETE ON contact_enquiry
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER contact_enquiry_no_truncate BEFORE TRUNCATE ON contact_enquiry
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
