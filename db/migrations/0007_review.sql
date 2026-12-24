CREATE TABLE "application_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"assigned_to" text,
	"assigned_by" text NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "application_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"file_ids" jsonb NOT NULL,
	"note" text,
	"accurate_wording" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_version_once" UNIQUE("application_id","version"),
	CONSTRAINT "application_version_number" CHECK ("application_version"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "application_assignment" ADD CONSTRAINT "application_assignment_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_assignment" ADD CONSTRAINT "application_assignment_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_assignment" ADD CONSTRAINT "application_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_version" ADD CONSTRAINT "application_version_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_assignment_application_idx" ON "application_assignment" USING btree ("application_id","assigned_at");--> statement-breakpoint

-- Hand-written from here. Applications sent before this version keep what was received as version 1.
INSERT INTO application_version (application_id, version, answers, file_ids, accurate_wording, sent_at)
SELECT a.id, 1, a.answers,
  coalesce((SELECT jsonb_agg(e.file_id ORDER BY e.created_at) FROM application_evidence e
    JOIN stored_file f ON f.id = e.file_id WHERE e.application_id = a.id AND f.removed_at IS NULL), '[]'),
  coalesce((SELECT d.wording FROM application_declaration d
    WHERE d.application_id = a.id AND d.statement = 'accurate'), 'not recorded'),
  sent.at
FROM application a
JOIN (SELECT application_id, max(changed_at) AS at FROM application_change
  WHERE to_status = 'submitted' GROUP BY application_id) sent ON sent.application_id = a.id;--> statement-breakpoint

CREATE TRIGGER application_version_no_change BEFORE UPDATE OR DELETE ON "application_version"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_version_no_truncate BEFORE TRUNCATE ON "application_version"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_assignment_no_change BEFORE UPDATE OR DELETE ON "application_assignment"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER application_assignment_no_truncate BEFORE TRUNCATE ON "application_assignment"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_application_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  current_status text;
BEGIN
  SELECT status INTO current_status FROM application WHERE id = NEW.application_id FOR UPDATE;
  IF current_status NOT IN ('draft', 'information_requested') THEN
    PERFORM refuse('a version is recorded only while the applicant is sending');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_version_check BEFORE INSERT ON "application_version"
  FOR EACH ROW EXECUTE FUNCTION check_application_version();--> statement-breakpoint

CREATE FUNCTION check_application_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM application WHERE id = NEW.application_id
    AND applicant_user_id IN (NEW.assigned_to, NEW.assigned_by)) THEN
    PERFORM refuse('a person cannot look after their own application');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_assignment_check BEFORE INSERT ON "application_assignment"
  FOR EACH ROW EXECUTE FUNCTION check_application_assignment();
--> statement-breakpoint

-- The previous app version sends without recording a version. This records it, so that no application is missing from the review list.
CREATE FUNCTION keep_first_application_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO application_version (application_id, version, answers, file_ids, accurate_wording, sent_at)
  SELECT a.id, 1, a.answers,
    coalesce((SELECT jsonb_agg(e.file_id ORDER BY e.created_at) FROM application_evidence e
      JOIN stored_file f ON f.id = e.file_id WHERE e.application_id = a.id AND f.removed_at IS NULL), '[]'),
    coalesce((SELECT d.wording FROM application_declaration d
      WHERE d.application_id = a.id AND d.statement = 'accurate'), 'not recorded'),
    NEW.changed_at
  FROM application a
  WHERE a.id = NEW.application_id AND a.status = 'draft'
    AND NOT EXISTS (SELECT 1 FROM application_version v WHERE v.application_id = a.id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
-- Triggers run in name order: this one comes before the one that changes the status.
CREATE TRIGGER application_change_a_version BEFORE INSERT ON "application_change"
  FOR EACH ROW WHEN (NEW.from_status = 'draft' AND NEW.to_status = 'submitted')
  EXECUTE FUNCTION keep_first_application_version();
