CREATE TABLE "attendance_rule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"minimum_minutes" integer NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_rule_name_unique" UNIQUE("name"),
	CONSTRAINT "attendance_rule_minimum" CHECK ("attendance_rule"."minimum_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "event_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"description" text NOT NULL,
	"host_name" text NOT NULL,
	"capacity" integer NOT NULL,
	"image_file_id" uuid,
	"image_alt" text,
	"status" text DEFAULT 'waiting' NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "event_change_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "event_change_status" CHECK ("event_change"."status" in ('waiting', 'applied', 'returned', 'withdrawn')),
	CONSTRAINT "event_change_period" CHECK ("event_change"."ends_at" > "event_change"."starts_at"),
	CONSTRAINT "event_change_capacity" CHECK ("event_change"."capacity" > 0),
	CONSTRAINT "event_change_image" CHECK (("event_change"."image_file_id" is null) = ("event_change"."image_alt" is null)),
	CONSTRAINT "event_change_settled" CHECK (("event_change"."status" = 'waiting') = ("event_change"."settled_at" is null))
);
--> statement-breakpoint
CREATE TABLE "event_guest" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"privacy_version" text,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "event_guest_id_event" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "event_joining" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"link" text NOT NULL,
	"note" text,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_one_recipient";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "recipient_guest_id" uuid;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "guests_allowed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "image_file_id" uuid;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "image_alt" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "attendance_rule_id" uuid;--> statement-breakpoint
ALTER TABLE "registration" ADD COLUMN "guest_id" uuid;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD CONSTRAINT "attendance_rule_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_change" ADD CONSTRAINT "event_change_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_change" ADD CONSTRAINT "event_change_image_file_id_stored_file_id_fk" FOREIGN KEY ("image_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_change" ADD CONSTRAINT "event_change_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_guest" ADD CONSTRAINT "event_guest_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_joining" ADD CONSTRAINT "event_joining_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_joining" ADD CONSTRAINT "event_joining_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_change_one_waiting" ON "event_change" USING btree ("event_id") WHERE "event_change"."status" = 'waiting';--> statement-breakpoint
CREATE UNIQUE INDEX "event_guest_one_open" ON "event_guest" USING btree ("event_id",lower("email")) WHERE "event_guest"."confirmed_at" is null;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_guest_id_event_guest_id_fk" FOREIGN KEY ("recipient_guest_id") REFERENCES "public"."event_guest"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_image_file_id_stored_file_id_fk" FOREIGN KEY ("image_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_attendance_rule_id_attendance_rule_id_fk" FOREIGN KEY ("attendance_rule_id") REFERENCES "public"."attendance_rule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_guest_fk" FOREIGN KEY ("guest_id","event_id") REFERENCES "public"."event_guest"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_guest_id_unique" UNIQUE("guest_id");--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register', 'event_change'));--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_guest_email" CHECK ("notification"."recipient_guest_id" is null or not "notification"."in_portal");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_one_recipient" CHECK (num_nonnulls("notification"."recipient_user_id", "notification"."recipient_mailbox", "notification"."recipient_guest_id") <= 1);--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image'));--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_guests" CHECK (not "event"."guests_allowed" or "event"."visibility" = 'public');--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_image" CHECK (("event"."image_file_id" is null) = ("event"."image_alt" is null));--> statement-breakpoint
ALTER TABLE "registration" ADD CONSTRAINT "registration_one_person" CHECK (num_nonnulls("registration"."member_id", "registration"."guest_id") <= 1);--> statement-breakpoint

-- Hand-written from here. Approved details change only through an approved change (decision 28).
CREATE OR REPLACE FUNCTION check_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  open_columns text[] := ARRAY['status', 'updated_at', 'zoom_meeting_id', 'cancelled_at', 'cancel_reason'];
  practical text[] := ARRAY['description', 'host_name', 'starts_at', 'ends_at', 'capacity', 'image_file_id', 'image_alt'];
  change event_change;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approval_request_id IS NOT NULL THEN
      PERFORM refuse('a new event starts as a draft without an approval request');
    END IF;
    RETURN NEW;
  END IF;
  IF (OLD.status, NEW.status) NOT IN (
    ('draft', 'draft'), ('draft', 'published'), ('draft', 'cancelled'), ('published', 'published'),
    ('published', 'cancelled'), ('published', 'completed'), ('completed', 'completed')
  ) THEN
    PERFORM refuse('this event status change is not allowed');
  END IF;
  IF OLD.status = 'draft' THEN
    open_columns := open_columns || ARRAY['approval_request_id', 'published_at'];
  ELSE
    IF (OLD.description, OLD.host_name, OLD.starts_at, OLD.ends_at, OLD.capacity, OLD.image_file_id, OLD.image_alt)
      IS DISTINCT FROM (NEW.description, NEW.host_name, NEW.starts_at, NEW.ends_at, NEW.capacity, NEW.image_file_id, NEW.image_alt)
    THEN
      SELECT * INTO change FROM event_change WHERE event_id = OLD.id AND status = 'waiting' FOR UPDATE;
      IF change.id IS NULL OR OLD.status <> 'published' OR NEW.status <> 'published'
        OR (change.description, change.host_name, change.starts_at, change.ends_at, change.capacity, change.image_file_id, change.image_alt)
        IS DISTINCT FROM (NEW.description, NEW.host_name, NEW.starts_at, NEW.ends_at, NEW.capacity, NEW.image_file_id, NEW.image_alt)
      THEN
        PERFORM refuse('approved event details cannot be changed without an approved change');
      END IF;
      PERFORM require_approval(change.approval_request_id, 'event_change');
      IF NEW.capacity < (SELECT count(*) FROM registration WHERE event_id = OLD.id AND status = 'registered') THEN
        PERFORM refuse('more people have a place than the event would hold');
      END IF;
      open_columns := open_columns || practical;
    END IF;
    IF OLD.attendance_minimum_minutes IS NULL THEN
      open_columns := open_columns || ARRAY['attendance_minimum_minutes', 'attendance_rule_id'];
    END IF;
  END IF;
  IF (OLD.status <> 'draft' OR OLD.approval_request_id IS NOT NULL)
    AND to_jsonb(OLD) - open_columns IS DISTINCT FROM to_jsonb(NEW) - open_columns THEN
    PERFORM refuse('approved event details cannot be changed');
  END IF;
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id
    AND NEW.approval_request_id IS NOT NULL THEN
    PERFORM require_open_request(NEW.approval_request_id, 'event_publication');
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    PERFORM require_approval(NEW.approval_request_id, 'event_publication');
    IF EXISTS (SELECT 1 FROM approval_decision
      WHERE request_id = NEW.approval_request_id AND decided_by = NEW.created_by) THEN
      PERFORM refuse('a person cannot approve an event they drafted');
    END IF;
    IF NEW.capacity IS NULL THEN
      PERFORM refuse('an event needs a number of places');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_event_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target event;
BEGIN
  SELECT * INTO target FROM event WHERE id = NEW.event_id FOR UPDATE;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'waiting' OR target.status <> 'published' THEN
      PERFORM refuse('only a published event can be changed, and a change starts by waiting');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'event_change');
    RETURN NEW;
  END IF;
  IF OLD.status <> 'waiting' OR NEW.status = 'waiting' THEN
    PERFORM refuse('this change is already settled');
  END IF;
  IF NEW.status = 'applied' THEN
    PERFORM require_approval(NEW.approval_request_id, 'event_change');
    IF (target.description, target.host_name, target.starts_at, target.ends_at, target.capacity, target.image_file_id, target.image_alt)
      IS DISTINCT FROM (NEW.description, NEW.host_name, NEW.starts_at, NEW.ends_at, NEW.capacity, NEW.image_file_id, NEW.image_alt)
    THEN
      PERFORM refuse('the event does not hold this change');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER event_change_check BEFORE INSERT OR UPDATE ON event_change
  FOR EACH ROW EXECUTE FUNCTION check_event_change();--> statement-breakpoint
CREATE TRIGGER event_change_guard BEFORE UPDATE ON event_change
  FOR EACH ROW EXECUTE FUNCTION guard_row('status', 'settled_at?');--> statement-breakpoint
CREATE TRIGGER attendance_rule_no_change BEFORE UPDATE ON attendance_rule
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- A guest needs a confirmed address, and an event that is open to guests.
CREATE FUNCTION check_registration_guest() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM event_guest g JOIN event e ON e.id = g.event_id
    WHERE g.id = NEW.guest_id AND g.event_id = NEW.event_id AND g.confirmed_at IS NOT NULL
      AND lower(g.email) = lower(NEW.email) AND e.guests_allowed
  ) THEN
    PERFORM refuse('a guest needs a confirmed address and an event open to guests');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER registration_guest_check BEFORE INSERT ON registration
  FOR EACH ROW WHEN (NEW.guest_id IS NOT NULL) EXECUTE FUNCTION check_registration_guest();--> statement-breakpoint

-- Kept for good, as in 0003.
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['attendance_rule', 'event_change', 'event_joining', 'event_guest'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
