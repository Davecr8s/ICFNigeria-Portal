CREATE SEQUENCE "public"."decision_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."minutes_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "decision_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"decision_id" uuid NOT NULL,
	"application_change_id" uuid,
	"approval_request_id" uuid,
	"note" text NOT NULL,
	"linked_by" text NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	"end_reason" text,
	CONSTRAINT "decision_link_one_target" CHECK (num_nonnulls("decision_link"."application_change_id", "decision_link"."approval_request_id") = 1),
	CONSTRAINT "decision_link_ended" CHECK (num_nonnulls("decision_link"."ended_at", "decision_link"."ended_by", "decision_link"."end_reason") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "minutes_attachment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"minutes_version_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"label" text NOT NULL,
	"is_private" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "minutes_attachment_once" UNIQUE("minutes_version_id","file_id")
);
--> statement-breakpoint
CREATE TABLE "minutes_closure" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"minutes_version_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"closed_by" text NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "minutes_closure_minutes_version_id_unique" UNIQUE("minutes_version_id")
);
--> statement-breakpoint
ALTER TABLE "decision" ADD COLUMN "change_note" text;--> statement-breakpoint
-- Written by hand: rows that exist already take these from their meeting, once, before the columns are closed.
ALTER TABLE "minutes_version" ADD COLUMN "meeting_title" text;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD COLUMN "meeting_on" date;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "minutes_version" DISABLE TRIGGER "minutes_version_guard";--> statement-breakpoint
ALTER TABLE "minutes_version" DISABLE TRIGGER "minutes_version_check";--> statement-breakpoint
UPDATE "minutes_version" v SET "meeting_title" = m."meeting_title", "meeting_on" = m."meeting_on", "owner_id" = v."drafted_by"
  FROM "minutes" m WHERE m."id" = v."minutes_id";--> statement-breakpoint
ALTER TABLE "minutes_version" ENABLE TRIGGER "minutes_version_guard";--> statement-breakpoint
ALTER TABLE "minutes_version" ENABLE TRIGGER "minutes_version_check";--> statement-breakpoint
ALTER TABLE "minutes_version" ALTER COLUMN "meeting_title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "minutes_version" ALTER COLUMN "meeting_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "minutes_version" ALTER COLUMN "owner_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD COLUMN "audience" text DEFAULT 'officers' NOT NULL;--> statement-breakpoint
ALTER TABLE "decision_link" ADD CONSTRAINT "decision_link_decision_id_decision_id_fk" FOREIGN KEY ("decision_id") REFERENCES "public"."decision"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision_link" ADD CONSTRAINT "decision_link_application_change_id_application_change_id_fk" FOREIGN KEY ("application_change_id") REFERENCES "public"."application_change"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision_link" ADD CONSTRAINT "decision_link_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision_link" ADD CONSTRAINT "decision_link_linked_by_user_id_fk" FOREIGN KEY ("linked_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision_link" ADD CONSTRAINT "decision_link_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_attachment" ADD CONSTRAINT "minutes_attachment_minutes_version_id_minutes_version_id_fk" FOREIGN KEY ("minutes_version_id") REFERENCES "public"."minutes_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_attachment" ADD CONSTRAINT "minutes_attachment_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_closure" ADD CONSTRAINT "minutes_closure_minutes_version_id_minutes_version_id_fk" FOREIGN KEY ("minutes_version_id") REFERENCES "public"."minutes_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_closure" ADD CONSTRAINT "minutes_closure_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decision_link_decision_idx" ON "decision_link" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "decision_link_request_idx" ON "decision_link" USING btree ("approval_request_id");--> statement-breakpoint
CREATE INDEX "decision_link_change_idx" ON "decision_link" USING btree ("application_change_id");--> statement-breakpoint
CREATE INDEX "minutes_attachment_file_idx" ON "minutes_attachment" USING btree ("file_id");--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes_version" ADD CONSTRAINT "minutes_version_audience" CHECK ("minutes_version"."audience" in ('officers', 'board'));--> statement-breakpoint

-- Hand-written from here (decision 33).
-- What the Board may see of a meeting: its newest approved version, if that was approved for the Board and not closed since.
-- Pages, searches and the download address all ask this one function.
CREATE FUNCTION minutes_shared_version(meeting uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT v.id FROM (
    SELECT id, audience FROM minutes_version
    WHERE minutes_id = meeting AND approved_at IS NOT NULL ORDER BY version DESC LIMIT 1
  ) v
  WHERE v.audience = 'board' AND NOT EXISTS (SELECT 1 FROM minutes_closure c WHERE c.minutes_version_id = v.id)
$$;--> statement-breakpoint

-- A paper belongs to one meeting, so that opening one meeting to the Board never opens a paper of another.
CREATE FUNCTION require_minutes_file(file uuid, meeting uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM stored_file WHERE id = file AND kind = 'minutes' AND scan_status = 'clean' AND removed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM refuse('minutes need a checked minutes file');
  END IF;
  IF EXISTS (SELECT 1 FROM minutes_version WHERE file_id = file AND minutes_id <> meeting)
    OR EXISTS (SELECT 1 FROM minutes_attachment a JOIN minutes_version v ON v.id = a.minutes_version_id
      WHERE a.file_id = file AND v.minutes_id <> meeting) THEN
    PERFORM refuse('a minutes file belongs to one meeting');
  END IF;
END;
$$;--> statement-breakpoint

-- As in 0003, and: the title, day and owner fall back to the meeting, so the version of the app before this one still works.
CREATE OR REPLACE FUNCTION check_minutes_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.meeting_title := coalesce(NEW.meeting_title, (SELECT meeting_title FROM minutes WHERE id = NEW.minutes_id));
    NEW.meeting_on := coalesce(NEW.meeting_on, (SELECT meeting_on FROM minutes WHERE id = NEW.minutes_id));
    NEW.owner_id := coalesce(NEW.owner_id, NEW.drafted_by);
    PERFORM require_minutes_file(NEW.file_id, NEW.minutes_id);
    IF NEW.approved_at IS NOT NULL THEN
      PERFORM refuse('minutes are approved only after a decision');
    END IF;
    IF NEW.approval_request_id IS NOT NULL THEN
      PERFORM require_open_request(NEW.approval_request_id, 'minutes');
    END IF;
  ELSIF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id THEN
    PERFORM require_open_request(NEW.approval_request_id, 'minutes');
    IF EXISTS (SELECT 1 FROM minutes_version WHERE minutes_id = NEW.minutes_id AND version > NEW.version) THEN
      PERFORM refuse('only the newest version of minutes can be sent');
    END IF;
  END IF;
  IF NEW.approved_at IS NOT NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'minutes');
    IF EXISTS (
      SELECT 1 FROM approval_decision d JOIN minutes_version v ON v.drafted_by = d.decided_by
      WHERE d.request_id = NEW.approval_request_id AND v.minutes_id = NEW.minutes_id
    ) THEN
      PERFORM refuse('nobody approves minutes they helped to write');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_minutes_attachment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target minutes_version;
BEGIN
  SELECT * INTO target FROM minutes_version WHERE id = NEW.minutes_version_id FOR UPDATE;
  IF target.approval_request_id IS NOT NULL THEN
    PERFORM refuse('a version that was sent keeps its attachments');
  END IF;
  IF target.file_id = NEW.file_id THEN
    PERFORM refuse('the minutes themselves are not an attachment');
  END IF;
  PERFORM require_minutes_file(NEW.file_id, target.minutes_id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER minutes_attachment_check BEFORE INSERT ON minutes_attachment
  FOR EACH ROW EXECUTE FUNCTION check_minutes_attachment();--> statement-breakpoint

CREATE FUNCTION check_minutes_closure() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM minutes_version
    WHERE id = NEW.minutes_version_id AND approved_at IS NOT NULL AND audience = 'board') THEN
    PERFORM refuse('only minutes that were opened to the Board can be closed to it');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER minutes_closure_check BEFORE INSERT ON minutes_closure
  FOR EACH ROW EXECUTE FUNCTION check_minutes_closure();--> statement-breakpoint

-- As in 0003, and a decision comes only from approved minutes.
CREATE OR REPLACE FUNCTION check_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.supersedes_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM decision WHERE id = NEW.supersedes_id AND reference = NEW.reference AND version = NEW.version - 1
  ) THEN
    PERFORM refuse('a decision can only follow its own previous version');
  END IF;
  IF NEW.minutes_version_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM minutes_version WHERE id = NEW.minutes_version_id AND approved_at IS NOT NULL
  ) THEN
    PERFORM refuse('a decision comes only from approved minutes');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_decision_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.application_change_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM application_change WHERE id = NEW.application_change_id AND to_status IN ('approved', 'declined')
  ) THEN
    PERFORM refuse('a decision is linked only to an answered application');
  END IF;
  IF NEW.approval_request_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM approval_request r WHERE r.id = NEW.approval_request_id AND r.withdrawn_at IS NULL
      AND r.kind IN ('fee_schedule', 'event_publication', 'event_change', 'certificate_release')
      AND EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id)
  ) THEN
    PERFORM refuse('a decision is linked only to an answered request of these kinds');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER decision_link_check BEFORE INSERT ON decision_link
  FOR EACH ROW EXECUTE FUNCTION check_decision_link();--> statement-breakpoint

-- Until ICF Nigeria approves how long minutes are kept (D14), no papers of a meeting can be removed.
CREATE FUNCTION keep_minutes_file() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM minutes_version WHERE file_id = NEW.id)
    OR EXISTS (SELECT 1 FROM minutes_attachment WHERE file_id = NEW.id) THEN
    PERFORM refuse('papers of a meeting are kept until a retention rule is approved');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER stored_file_keep_minutes BEFORE UPDATE ON stored_file
  FOR EACH ROW WHEN (OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL AND OLD.kind = 'minutes')
  EXECUTE FUNCTION keep_minutes_file();--> statement-breakpoint

-- Kept for good, as in 0003.
CREATE TRIGGER minutes_no_change BEFORE UPDATE ON minutes
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER minutes_attachment_no_change BEFORE UPDATE OR DELETE ON minutes_attachment
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER minutes_attachment_no_truncate BEFORE TRUNCATE ON minutes_attachment
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER minutes_closure_no_change BEFORE UPDATE OR DELETE ON minutes_closure
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER minutes_closure_no_truncate BEFORE TRUNCATE ON minutes_closure
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER decision_link_guard BEFORE UPDATE ON decision_link
  FOR EACH ROW EXECUTE FUNCTION guard_row('ended_at?', 'ended_by?', 'end_reason?');--> statement-breakpoint
CREATE TRIGGER decision_link_no_delete BEFORE DELETE ON decision_link
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER decision_link_no_truncate BEFORE TRUNCATE ON decision_link
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
