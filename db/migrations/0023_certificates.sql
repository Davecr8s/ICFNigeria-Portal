CREATE TABLE "certificate_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"certificate_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"recipient_name" text,
	"template_id" uuid,
	"approval_request_id" uuid NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_change_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "certificate_change_kind" CHECK ("certificate_change"."kind" in ('correct', 'withdraw')),
	CONSTRAINT "certificate_change_content" CHECK (num_nonnulls("certificate_change"."recipient_name", "certificate_change"."template_id") = case "certificate_change"."kind" when 'correct' then 2 else 0 end)
);
--> statement-breakpoint
CREATE TABLE "certificate_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"lead" text NOT NULL,
	"statement" text NOT NULL,
	"signatory_name" text,
	"signatory_role" text,
	"signature_file_id" uuid,
	"show_minutes" boolean NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_template_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "certificate_template_version" UNIQUE("name","version"),
	CONSTRAINT "certificate_template_number" CHECK ("certificate_template"."version" > 0),
	CONSTRAINT "certificate_template_signatory" CHECK (("certificate_template"."signatory_name" is null) = ("certificate_template"."signatory_role" is null) and ("certificate_template"."signature_file_id" is null or "certificate_template"."signatory_name" is not null))
);
--> statement-breakpoint
ALTER TABLE "certificate" DROP CONSTRAINT "certificate_batch_item_id_unique";--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "event_title" text;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "minutes_attended" integer;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "credit_type" text;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "credit_wording" text;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "status" text DEFAULT 'waiting' NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "credit_type" text;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "credit_wording" text;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "credit_authority" text;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "credit_evidence_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate_change" ADD CONSTRAINT "certificate_change_certificate_id_certificate_id_fk" FOREIGN KEY ("certificate_id") REFERENCES "public"."certificate"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_change" ADD CONSTRAINT "certificate_change_template_id_certificate_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."certificate_template"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_change" ADD CONSTRAINT "certificate_change_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_change" ADD CONSTRAINT "certificate_change_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template" ADD CONSTRAINT "certificate_template_signature_file_id_stored_file_id_fk" FOREIGN KEY ("signature_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template" ADD CONSTRAINT "certificate_template_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template" ADD CONSTRAINT "certificate_template_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "certificate_change_certificate_idx" ON "certificate_change" USING btree ("certificate_id");--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_template_id_certificate_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."certificate_template"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_template_id_certificate_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."certificate_template"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_credit_evidence_id_stored_file_id_fk" FOREIGN KEY ("credit_evidence_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "certificate_first" ON "certificate" USING btree ("batch_item_id") WHERE "certificate"."replaces_certificate_id" is null;--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register', 'event_change', 'attendance_rule', 'certificate_template', 'certificate_change'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image', 'attendance_report', 'certificate_signature', 'credit_evidence'));--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_status" CHECK ("certificate"."status" in ('waiting', 'ready', 'failed'));--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_document" CHECK (("certificate"."status" = 'ready') = ("certificate"."file_id" is not null));--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_content" CHECK (num_nonnulls("certificate"."template_id", "certificate"."event_title", "certificate"."starts_at", "certificate"."ends_at") in (0, 4) and ("certificate"."credit_type" is null) = ("certificate"."credit_wording" is null));--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_credit" CHECK (num_nonnulls("certificate_batch"."credit_type", "certificate_batch"."credit_wording", "certificate_batch"."credit_authority", "certificate_batch"."credit_evidence_id") in (0, 4) and ("certificate_batch"."credit_type" is null or "certificate_batch"."template_id" is not null));--> statement-breakpoint

-- Hand-written from here. A certificate comes only from an approved list or an approved correction (decision 31).
CREATE FUNCTION check_certificate_template() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM require_open_request(NEW.approval_request_id, 'certificate_template');
  IF NEW.signature_file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM stored_file WHERE id = NEW.signature_file_id AND kind = 'certificate_signature'
      AND scan_status = 'clean' AND removed_at IS NULL
  ) THEN
    PERFORM refuse('a signature must be a checked file');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_template_check BEFORE INSERT ON certificate_template
  FOR EACH ROW EXECUTE FUNCTION check_certificate_template();--> statement-breakpoint

-- As in 0022, and the design is approved too.
CREATE OR REPLACE FUNCTION check_certificate_batch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target event;
BEGIN
  SELECT * INTO target FROM event WHERE id = NEW.event_id FOR UPDATE;
  PERFORM require_open_request(NEW.approval_request_id, 'certificate_release');
  IF NEW.import_id IS NULL OR NEW.import_id IS DISTINCT FROM current_attendance_import(NEW.event_id)
    OR NEW.rule_id IS NULL OR NEW.rule_id IS DISTINCT FROM target.attendance_rule_id THEN
    PERFORM refuse('a list needs the report in use and the rule of its event');
  END IF;
  IF EXISTS (SELECT 1 FROM attendance_entry
    WHERE import_id = NEW.import_id AND registration_id IS NULL AND set_aside IS NULL) THEN
    PERFORM refuse('some rows of the report still wait for a person');
  END IF;
  IF EXISTS (
    SELECT 1 FROM certificate_batch b JOIN approval_request r ON r.id = b.approval_request_id
    WHERE b.event_id = NEW.event_id AND r.withdrawn_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id)
  ) THEN
    PERFORM refuse('a list of this event already waits for a decision');
  END IF;
  IF NEW.template_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM certificate_template WHERE id = NEW.template_id
      AND is_approved(approval_request_id, 'certificate_template')
  ) THEN
    PERFORM refuse('a list needs an approved certificate design');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_certificate_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target certificate;
BEGIN
  PERFORM require_open_request(NEW.approval_request_id, 'certificate_change');
  SELECT * INTO target FROM certificate WHERE id = NEW.certificate_id FOR UPDATE;
  IF target.revoked_at IS NOT NULL OR target.template_id IS NULL THEN
    PERFORM refuse('only a valid certificate can be corrected or withdrawn');
  END IF;
  IF EXISTS (
    SELECT 1 FROM certificate_change c JOIN approval_request r ON r.id = c.approval_request_id
    WHERE c.certificate_id = NEW.certificate_id AND r.withdrawn_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id)
  ) THEN
    PERFORM refuse('a change of this certificate already waits for a decision');
  END IF;
  IF NEW.template_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM certificate_template WHERE id = NEW.template_id
      AND is_approved(approval_request_id, 'certificate_template')
  ) THEN
    PERFORM refuse('a correction needs an approved certificate design');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_change_check BEFORE INSERT ON certificate_change
  FOR EACH ROW EXECUTE FUNCTION check_certificate_change();--> statement-breakpoint

-- Everything printed is compared with the records that were approved.
CREATE OR REPLACE FUNCTION check_certificate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  item certificate_batch_item;
  batch certificate_batch;
  judged eligibility_decision;
  correction certificate_change;
  person_name text;
  template uuid;
BEGIN
  SELECT * INTO item FROM certificate_batch_item WHERE id = NEW.batch_item_id;
  SELECT * INTO batch FROM certificate_batch WHERE id = item.batch_id;
  PERFORM require_approval(batch.approval_request_id, 'certificate_release');
  SELECT * INTO judged FROM eligibility_decision WHERE registration_id = NEW.registration_id
    ORDER BY decided_at DESC, id DESC LIMIT 1;
  IF item.decision_id IS DISTINCT FROM judged.id THEN
    PERFORM refuse('eligibility was decided again after this list was made');
  END IF;
  IF NEW.replaces_certificate_id IS NULL THEN
    SELECT full_name INTO person_name FROM registration WHERE id = NEW.registration_id;
    template := batch.template_id;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM certificate WHERE id = NEW.replaces_certificate_id
        AND registration_id = NEW.registration_id AND batch_item_id = NEW.batch_item_id AND revoked_at IS NOT NULL
    ) THEN
      PERFORM refuse('only a revoked certificate of the same person can be replaced');
    END IF;
    SELECT * INTO correction FROM certificate_change WHERE certificate_id = NEW.replaces_certificate_id
      AND kind = 'correct' AND is_approved(approval_request_id, 'certificate_change');
    IF correction.id IS NULL THEN
      PERFORM refuse('a replacement needs an approved correction');
    END IF;
    person_name := correction.recipient_name;
    template := correction.template_id;
  END IF;
  IF NEW.template_id IS NULL OR NEW.template_id IS DISTINCT FROM template THEN
    PERFORM refuse('a certificate needs the design that was approved for it');
  END IF;
  IF NEW.status <> 'waiting' OR NEW.revoked_at IS NOT NULL
    OR NEW.recipient_name IS DISTINCT FROM person_name
    OR (NEW.credit_type, NEW.credit_wording) IS DISTINCT FROM (batch.credit_type, batch.credit_wording)
    OR NEW.minutes_attended IS DISTINCT FROM (
      SELECT CASE WHEN show_minutes THEN judged.minutes_attended END FROM certificate_template WHERE id = template)
    OR NOT EXISTS (SELECT 1 FROM event WHERE id = batch.event_id AND title = NEW.event_title
      AND starts_at = NEW.starts_at AND ends_at = NEW.ends_at) THEN
    PERFORM refuse('a certificate says exactly what was approved');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER certificate_guard ON certificate;--> statement-breakpoint
CREATE TRIGGER certificate_guard BEFORE UPDATE ON certificate
  FOR EACH ROW EXECUTE FUNCTION guard_row('file_id?', 'revoked_at?', 'revoked_by?', 'revoke_reason?', 'status', 'attempts', 'last_error');--> statement-breakpoint
CREATE FUNCTION check_certificate_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM certificate_change
    WHERE certificate_id = NEW.id AND is_approved(approval_request_id, 'certificate_change')
  ) THEN
    PERFORM refuse('a certificate is revoked only by an approved change');
  END IF;
  IF OLD.file_id IS NULL AND NEW.file_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM stored_file WHERE id = NEW.file_id AND kind = 'certificate' AND scan_status = 'clean'
  ) THEN
    PERFORM refuse('a certificate needs a certificate file');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_update_check BEFORE UPDATE ON certificate
  FOR EACH ROW EXECUTE FUNCTION check_certificate_update();--> statement-breakpoint

-- Kept for good, as in 0003.
CREATE TRIGGER certificate_template_no_change BEFORE UPDATE OR DELETE ON certificate_template
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER certificate_template_no_truncate BEFORE TRUNCATE ON certificate_template
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER certificate_change_no_change BEFORE UPDATE OR DELETE ON certificate_change
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER certificate_change_no_truncate BEFORE TRUNCATE ON certificate_change
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
