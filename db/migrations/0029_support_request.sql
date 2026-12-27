CREATE TABLE "support_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"full_name" text,
	"email" text,
	"subject" text,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"erased_at" timestamp with time zone,
	CONSTRAINT "support_request_category" CHECK ("support_request"."category" in ('joining', 'signing_in', 'membership', 'payments', 'events', 'certificates', 'profile', 'technical', 'other')),
	CONSTRAINT "support_request_whole" CHECK (num_nonnulls("support_request"."full_name", "support_request"."email", "support_request"."subject", "support_request"."message") = case when "support_request"."erased_at" is null then 4 else 0 end),
	CONSTRAINT "support_request_size" CHECK (length("support_request"."subject") <= 120 and length("support_request"."message") <= 2000)
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_mailbox";--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_mailbox" CHECK ("notification"."recipient_mailbox" in ('membership', 'support'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

CREATE FUNCTION check_support_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.erased_at IS NOT NULL OR NEW.erased_at IS NULL THEN
    RAISE EXCEPTION 'a question to support can only be erased' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER support_request_check BEFORE UPDATE ON support_request
  FOR EACH ROW EXECUTE FUNCTION check_support_request();--> statement-breakpoint
CREATE TRIGGER support_request_guard BEFORE UPDATE ON support_request
  FOR EACH ROW EXECUTE FUNCTION guard_row('full_name', 'email', 'subject', 'message', 'erased_at?');--> statement-breakpoint
CREATE TRIGGER support_request_no_delete BEFORE DELETE ON support_request
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER support_request_no_truncate BEFORE TRUNCATE ON support_request
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
