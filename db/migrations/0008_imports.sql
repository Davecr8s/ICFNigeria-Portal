CREATE TABLE "import_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"source" text NOT NULL,
	"file_id" uuid NOT NULL,
	"file_sha256" text NOT NULL,
	"version_label" text NOT NULL,
	"file_date" date NOT NULL,
	"status" text DEFAULT 'uploaded' NOT NULL,
	"problem" text,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_batch_reference_unique" UNIQUE("reference"),
	CONSTRAINT "import_batch_file_id_unique" UNIQUE("file_id"),
	CONSTRAINT "import_batch_source" CHECK ("import_batch"."source" in ('master_list', 'global_report')),
	CONSTRAINT "import_batch_status" CHECK ("import_batch"."status" in ('uploaded', 'checking', 'failed', 'review', 'committed', 'cancelled')),
	CONSTRAINT "import_batch_sha256" CHECK ("import_batch"."file_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "import_batch_problem" CHECK (("import_batch"."status" = 'failed') = ("import_batch"."problem" is not null))
);
--> statement-breakpoint
CREATE TABLE "import_check" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"columns" jsonb NOT NULL,
	"ignored" jsonb NOT NULL,
	"date_format" text NOT NULL,
	"requested_by" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_check_number" UNIQUE("import_id","number"),
	CONSTRAINT "import_check_date_format" CHECK ("import_check"."date_format" in ('ymd', 'dmy', 'mdy'))
);
--> statement-breakpoint
CREATE TABLE "import_commit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_id" uuid NOT NULL,
	"check_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"approved_by" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_commit_import_id_unique" UNIQUE("import_id")
);
--> statement-breakpoint
CREATE TABLE "import_row" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"check_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"data" jsonb NOT NULL,
	"result" text NOT NULL,
	"reasons" jsonb NOT NULL,
	"notes" jsonb NOT NULL,
	"member_id" uuid,
	"candidates" jsonb NOT NULL,
	CONSTRAINT "import_row_number" UNIQUE("check_id","row_number"),
	CONSTRAINT "import_row_result" CHECK ("import_row"."result" in ('ready', 'no_change', 'duplicate', 'conflict', 'held', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "import_row_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"row_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"member_id" uuid,
	"reason" text NOT NULL,
	"decided_by" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_row_decision_value" CHECK ("import_row_decision"."decision" in ('same_person', 'new_person', 'leave_out')),
	CONSTRAINT "import_row_decision_member" CHECK (("import_row_decision"."decision" = 'same_person') = ("import_row_decision"."member_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "import_row_outcome" (
	"row_id" uuid PRIMARY KEY NOT NULL,
	"commit_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"why" text,
	"member_id" uuid,
	CONSTRAINT "import_row_outcome_value" CHECK ("import_row_outcome"."outcome" in ('member_created', 'chapter_id_added', 'global_id_linked', 'status_recorded', 'no_change', 'left_out')),
	CONSTRAINT "import_row_outcome_why" CHECK (("import_row_outcome"."outcome" = 'left_out') = ("import_row_outcome"."why" is not null))
);
--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_check" ADD CONSTRAINT "import_check_import_id_import_batch_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."import_batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_check" ADD CONSTRAINT "import_check_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_commit" ADD CONSTRAINT "import_commit_import_id_import_batch_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."import_batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_commit" ADD CONSTRAINT "import_commit_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_commit" ADD CONSTRAINT "import_commit_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row" ADD CONSTRAINT "import_row_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row" ADD CONSTRAINT "import_row_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_decision" ADD CONSTRAINT "import_row_decision_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_decision" ADD CONSTRAINT "import_row_decision_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_decision" ADD CONSTRAINT "import_row_decision_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_outcome" ADD CONSTRAINT "import_row_outcome_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_outcome" ADD CONSTRAINT "import_row_outcome_commit_id_import_commit_id_fk" FOREIGN KEY ("commit_id") REFERENCES "public"."import_commit"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_row_outcome" ADD CONSTRAINT "import_row_outcome_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_batch_content_idx" ON "import_batch" USING btree ("source","file_sha256");--> statement-breakpoint
CREATE INDEX "import_batch_status_idx" ON "import_batch" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "import_row_result_idx" ON "import_row" USING btree ("check_id","result","row_number");--> statement-breakpoint
CREATE INDEX "import_row_decision_row_idx" ON "import_row_decision" USING btree ("row_id","decided_at");--> statement-breakpoint
CREATE INDEX "import_row_outcome_commit_idx" ON "import_row_outcome" USING btree ("commit_id","outcome");--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source'));--> statement-breakpoint

-- Hand-written from here. History that is never changed, as in 0003.
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'import_check', 'import_row', 'import_row_decision', 'import_commit', 'import_row_outcome'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_change', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_batch_guard BEFORE UPDATE ON "import_batch"
  FOR EACH ROW EXECUTE FUNCTION guard_row('status', 'problem', 'updated_at');--> statement-breakpoint
CREATE TRIGGER import_batch_no_delete BEFORE DELETE ON "import_batch"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER import_batch_no_truncate BEFORE TRUNCATE ON "import_batch"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_import_batch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'uploaded' THEN
      PERFORM refuse('a new import starts as uploaded');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM stored_file WHERE id = NEW.file_id AND kind = 'import_source'
      AND sha256 = NEW.file_sha256 AND uploaded_by = NEW.uploaded_by) THEN
      PERFORM refuse('an import needs its own uploaded file');
    END IF;
  ELSIF NEW.status <> OLD.status THEN
    IF (OLD.status, NEW.status) NOT IN (
      ('uploaded', 'checking'), ('uploaded', 'cancelled'), ('checking', 'review'), ('checking', 'failed'),
      ('failed', 'checking'), ('failed', 'cancelled'), ('review', 'checking'), ('review', 'cancelled'),
      ('review', 'committed')) THEN
      PERFORM refuse('an import cannot take this step');
    END IF;
    IF NEW.status = 'committed' AND NOT EXISTS (SELECT 1 FROM import_commit WHERE import_id = NEW.id) THEN
      PERFORM refuse('an import needs an approval before it is committed');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_batch_check BEFORE INSERT OR UPDATE ON "import_batch"
  FOR EACH ROW EXECUTE FUNCTION check_import_batch();--> statement-breakpoint

CREATE FUNCTION check_import_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM import_check c JOIN import_batch b ON b.id = c.import_id
    WHERE c.id = NEW.check_id AND b.status = 'checking') THEN
    PERFORM refuse('rows are written only while an import is being checked');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_row_check BEFORE INSERT ON "import_row"
  FOR EACH ROW EXECUTE FUNCTION check_import_row();--> statement-breakpoint

CREATE FUNCTION check_import_row_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  batch import_batch;
BEGIN
  SELECT b.* INTO batch FROM import_row r JOIN import_check c ON c.id = r.check_id
    JOIN import_batch b ON b.id = c.import_id WHERE r.id = NEW.row_id;
  IF batch.status IS DISTINCT FROM 'review' THEN
    PERFORM refuse('a row is decided only while its import is in review');
  END IF;
  IF NEW.decision <> 'leave_out' AND NEW.decided_by = batch.uploaded_by THEN
    PERFORM refuse('a person cannot decide who is in a file they uploaded');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_row_decision_check BEFORE INSERT ON "import_row_decision"
  FOR EACH ROW EXECUTE FUNCTION check_import_row_decision();--> statement-breakpoint

CREATE FUNCTION check_import_commit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  batch import_batch;
BEGIN
  SELECT * INTO batch FROM import_batch WHERE id = NEW.import_id FOR UPDATE;
  IF batch.status IS DISTINCT FROM 'review' THEN
    PERFORM refuse('only an import in review can be approved');
  END IF;
  IF NEW.approved_by = batch.uploaded_by THEN
    PERFORM refuse('a person cannot approve a file they uploaded');
  END IF;
  IF NEW.check_id IS DISTINCT FROM
    (SELECT id FROM import_check WHERE import_id = NEW.import_id ORDER BY number DESC LIMIT 1) THEN
    PERFORM refuse('an approval covers the newest check only');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_commit_check BEFORE INSERT ON "import_commit"
  FOR EACH ROW EXECUTE FUNCTION check_import_commit();--> statement-breakpoint

CREATE FUNCTION check_import_row_outcome() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM import_commit m JOIN import_row r ON r.check_id = m.check_id
    JOIN import_batch b ON b.id = m.import_id
    WHERE m.id = NEW.commit_id AND r.id = NEW.row_id AND b.status = 'review') THEN
    PERFORM refuse('an outcome belongs to a row of the approved check');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_row_outcome_check BEFORE INSERT ON "import_row_outcome"
  FOR EACH ROW EXECUTE FUNCTION check_import_row_outcome();--> statement-breakpoint

-- Every row of the approved check has one outcome before the import counts as committed.
CREATE FUNCTION check_import_complete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM import_commit m JOIN import_row r ON r.check_id = m.check_id
    LEFT JOIN import_row_outcome o ON o.row_id = r.id
    WHERE m.import_id = NEW.id AND o.row_id IS NULL) THEN
    PERFORM refuse('every row needs an outcome');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_batch_complete BEFORE UPDATE ON "import_batch"
  FOR EACH ROW WHEN (NEW.status = 'committed' AND OLD.status <> 'committed')
  EXECUTE FUNCTION check_import_complete();
