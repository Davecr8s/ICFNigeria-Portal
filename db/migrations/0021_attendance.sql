CREATE TABLE "event_session" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"managed" boolean DEFAULT false NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_session_kind" CHECK ("event_session"."kind" in ('meeting', 'webinar'))
);
--> statement-breakpoint
CREATE TABLE "zoom_sync" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"registration_id" uuid,
	"status" text DEFAULT 'waiting' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zoom_sync_once" UNIQUE NULLS NOT DISTINCT("event_id","registration_id"),
	CONSTRAINT "zoom_sync_status" CHECK ("zoom_sync"."status" in ('waiting', 'done', 'failed')),
	CONSTRAINT "zoom_sync_error" CHECK ("zoom_sync"."last_error" ~ '^[a-z_]{1,40}$'),
	CONSTRAINT "zoom_sync_failed" CHECK ("zoom_sync"."status" <> 'failed' or "zoom_sync"."last_error" is not null)
);
--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD COLUMN "reported_registrant_id" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "replaces_id" uuid;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "replace_reason" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "heading_row" integer;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "name_column" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "email_column" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "registrant_column" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "joined_column" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "left_column" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "day_order" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "left_out" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD COLUMN "left_out_reason" text;--> statement-breakpoint
ALTER TABLE "event_session" ADD CONSTRAINT "event_session_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_session" ADD CONSTRAINT "event_session_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zoom_sync" ADD CONSTRAINT "zoom_sync_event_id_event_session_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event_session"("event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zoom_sync" ADD CONSTRAINT "zoom_sync_registration_fk" FOREIGN KEY ("registration_id","event_id") REFERENCES "public"."registration"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_replaces_id_attendance_import_id_fk" FOREIGN KEY ("replaces_id") REFERENCES "public"."attendance_import"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_replaces" UNIQUE("replaces_id");--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image', 'attendance_report'));--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_day_order" CHECK ("attendance_import"."day_order" in ('year', 'day', 'month'));--> statement-breakpoint
ALTER TABLE "attendance_import" ADD CONSTRAINT "attendance_import_reason" CHECK (("attendance_import"."replaces_id" is null) = ("attendance_import"."replace_reason" is null) and "attendance_import"."left_out" >= 0 and ("attendance_import"."left_out" = 0) = ("attendance_import"."left_out_reason" is null));--> statement-breakpoint

-- Hand-written from here. One line of versions for each event, and none after people were judged by it (decision 29).
CREATE FUNCTION check_attendance_import() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target event;
  current uuid;
BEGIN
  SELECT * INTO target FROM event WHERE id = NEW.event_id FOR UPDATE;
  IF target.status NOT IN ('published', 'completed') THEN
    PERFORM refuse('attendance belongs to an event that took place');
  END IF;
  SELECT id INTO current FROM attendance_import i WHERE event_id = NEW.event_id
    AND NOT EXISTS (SELECT 1 FROM attendance_import n WHERE n.replaces_id = i.id);
  IF current IS DISTINCT FROM NEW.replaces_id THEN
    PERFORM refuse('a new attendance report replaces the current one of its event');
  END IF;
  IF EXISTS (SELECT 1 FROM eligibility_decision d JOIN registration r ON r.id = d.registration_id
    WHERE r.event_id = NEW.event_id) THEN
    PERFORM refuse('people were already judged by the attendance of this event');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER attendance_import_check BEFORE INSERT ON attendance_import
  FOR EACH ROW EXECUTE FUNCTION check_attendance_import();--> statement-breakpoint
CREATE TRIGGER zoom_sync_guard BEFORE UPDATE ON zoom_sync
  FOR EACH ROW EXECUTE FUNCTION guard_row('status', 'version', 'attempts', 'last_error', 'updated_at');--> statement-breakpoint

-- Kept for good, as in 0003.
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['event_session', 'zoom_sync'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
