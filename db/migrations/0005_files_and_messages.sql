CREATE TABLE "optional_message_choice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"agreed" boolean NOT NULL,
	"wording" text NOT NULL,
	"chosen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_status";--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "by_email" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "in_portal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "refusal" text;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "released_type" text;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "released_size" bigint;--> statement-breakpoint
ALTER TABLE "stored_file" ADD COLUMN "released_sha256" text;--> statement-breakpoint
ALTER TABLE "optional_message_choice" ADD CONSTRAINT "optional_message_choice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "optional_message_choice_user_idx" ON "optional_message_choice" USING btree ("user_id","chosen_at");--> statement-breakpoint
CREATE INDEX "notification_recipient_idx" ON "notification" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX "notification_waiting_idx" ON "notification" USING btree ("created_at") WHERE "notification"."status" in ('queued', 'sending', 'held');--> statement-breakpoint
CREATE INDEX "stored_file_uploader_idx" ON "stored_file" USING btree ("uploaded_by","created_at");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_error_code" CHECK ("notification"."last_error" ~ '^[a-z_]{1,40}$');--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_status" CHECK ("notification"."status" in ('queued', 'sending', 'held', 'sent', 'failed', 'cancelled'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_refusal" CHECK ("stored_file"."refusal" in ('wrong_type', 'damaged', 'locked', 'active_content', 'unsafe'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_checked" CHECK (("stored_file"."scan_status" = 'clean') = (num_nonnulls("stored_file"."released_type", "stored_file"."released_size", "stored_file"."released_sha256") = 3) and ("stored_file"."scan_status" = 'rejected') = ("stored_file"."refusal" is not null) and ("stored_file"."scan_status" = 'pending') = ("stored_file"."checked_at" is null));--> statement-breakpoint

-- Hand-written from here. Protection of recorded rows, as in 0003.

DROP TRIGGER stored_file_guard ON "stored_file";--> statement-breakpoint
CREATE TRIGGER stored_file_guard BEFORE UPDATE ON "stored_file"
  FOR EACH ROW EXECUTE FUNCTION guard_row('scan_status', 'removed_at?', 'remove_reason?', 'checked_at?', 'refusal?',
    'released_type?', 'released_size?', 'released_sha256?');--> statement-breakpoint

CREATE FUNCTION check_stored_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.scan_status IS DISTINCT FROM OLD.scan_status AND OLD.scan_status <> 'pending' THEN
    PERFORM refuse('a file is checked once');
  END IF;
  IF NEW.scan_status = 'clean' AND OLD.scan_status = 'pending' AND OLD.removed_at IS NOT NULL THEN
    PERFORM refuse('a removed file cannot be released');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER stored_file_check BEFORE UPDATE ON "stored_file"
  FOR EACH ROW EXECUTE FUNCTION check_stored_file();--> statement-breakpoint
CREATE TRIGGER stored_file_no_delete BEFORE DELETE ON "stored_file"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER stored_file_no_truncate BEFORE TRUNCATE ON "stored_file"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

DROP TRIGGER notification_guard ON "notification";--> statement-breakpoint
CREATE TRIGGER notification_guard BEFORE UPDATE ON "notification"
  FOR EACH ROW EXECUTE FUNCTION guard_row('status', 'settled_at', 'attempts', 'claimed_at', 'last_error', 'read_at?');--> statement-breakpoint

-- A sent message stays sent, so nothing can put it back in the queue.
CREATE FUNCTION check_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status IN ('sent', 'cancelled') THEN
    PERFORM refuse('a sent or cancelled message cannot be sent again');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER notification_check BEFORE UPDATE ON "notification"
  FOR EACH ROW EXECUTE FUNCTION check_notification();--> statement-breakpoint

CREATE TRIGGER optional_message_choice_no_change BEFORE UPDATE OR DELETE ON "optional_message_choice"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER optional_message_choice_no_truncate BEFORE TRUNCATE ON "optional_message_choice"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
