CREATE TABLE "attendance_review" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "attendance_review_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"entry_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"registration_id" uuid,
	"basis" text NOT NULL,
	"reason" text NOT NULL,
	"decided_by" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_review_outcome" CHECK ("attendance_review"."outcome" in ('matched', 'not_registered', 'not_a_person', 'repeat')),
	CONSTRAINT "attendance_review_basis" CHECK ("attendance_review"."basis" in ('registrant', 'email', 'person')),
	CONSTRAINT "attendance_review_match" CHECK (("attendance_review"."outcome" = 'matched') = ("attendance_review"."registration_id" is not null) and ("attendance_review"."basis" = 'person' or "attendance_review"."outcome" = 'matched'))
);
--> statement-breakpoint
CREATE TABLE "eligibility_exception" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"registration_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"import_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"asked_by" text NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "attendance_rule" DROP CONSTRAINT "attendance_rule_name_unique";--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "attendance_entry" DROP CONSTRAINT "attendance_entry_match_reason";--> statement-breakpoint
ALTER TABLE "attendance_rule" DROP CONSTRAINT "attendance_rule_minimum";--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD COLUMN "set_aside" text;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD COLUMN "scheduled_only" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD COLUMN "approval_request_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD COLUMN "rule_id" uuid;--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD COLUMN "batch_id" uuid;--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD COLUMN "seconds_attended" integer;--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_id_event" UNIQUE("id","event_id");--> statement-breakpoint
ALTER TABLE "attendance_review" ADD CONSTRAINT "attendance_review_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_review" ADD CONSTRAINT "attendance_review_entry_fk" FOREIGN KEY ("entry_id","event_id") REFERENCES "public"."attendance_entry"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_review" ADD CONSTRAINT "attendance_review_registration_fk" FOREIGN KEY ("registration_id","event_id") REFERENCES "public"."registration"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_exception" ADD CONSTRAINT "eligibility_exception_asked_by_user_id_fk" FOREIGN KEY ("asked_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_exception" ADD CONSTRAINT "eligibility_exception_registration_fk" FOREIGN KEY ("registration_id","event_id") REFERENCES "public"."registration"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_exception" ADD CONSTRAINT "eligibility_exception_import_fk" FOREIGN KEY ("import_id","event_id") REFERENCES "public"."attendance_import"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_review_entry_idx" ON "attendance_review" USING btree ("entry_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "eligibility_exception_one_open" ON "eligibility_exception" USING btree ("registration_id","import_id") WHERE "eligibility_exception"."withdrawn_at" is null;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD CONSTRAINT "attendance_rule_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_rule_id_attendance_rule_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."attendance_rule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_batch" ADD CONSTRAINT "certificate_batch_import_fk" FOREIGN KEY ("import_id","event_id") REFERENCES "public"."attendance_import"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD CONSTRAINT "eligibility_decision_batch_id_certificate_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."certificate_batch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD CONSTRAINT "attendance_rule_approval_request_id_unique" UNIQUE("approval_request_id");--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD CONSTRAINT "attendance_rule_version" UNIQUE("name","version");--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD CONSTRAINT "eligibility_decision_once" UNIQUE("batch_id","registration_id");--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register', 'event_change', 'attendance_rule'));--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_set_aside" CHECK ("attendance_entry"."set_aside" in ('not_registered', 'not_a_person', 'repeat'));--> statement-breakpoint
ALTER TABLE "attendance_entry" ADD CONSTRAINT "attendance_entry_match_reason" CHECK ((num_nonnulls("attendance_entry"."registration_id", "attendance_entry"."set_aside") = 0) = ("attendance_entry"."match_reason" is null) and num_nonnulls("attendance_entry"."registration_id", "attendance_entry"."set_aside") <= 1);--> statement-breakpoint
ALTER TABLE "attendance_rule" ADD CONSTRAINT "attendance_rule_minimum" CHECK ("attendance_rule"."minimum_minutes" > 0 and "attendance_rule"."version" > 0);--> statement-breakpoint
ALTER TABLE "eligibility_decision" ADD CONSTRAINT "eligibility_decision_seconds" CHECK ("eligibility_decision"."seconds_attended" is null or ("eligibility_decision"."seconds_attended" >= 0 and "eligibility_decision"."minutes_attended" = "eligibility_decision"."seconds_attended" / 60 and ("eligibility_decision"."outcome" <> 'exception' or "eligibility_decision"."seconds_attended" > 0)));--> statement-breakpoint

-- Hand-written from here. Who qualifies: an approved rule, settled rows and an approved list (decision 30).
CREATE FUNCTION is_approved(request uuid, expected_kind text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM approval_request r WHERE r.id = request AND r.kind = expected_kind AND r.withdrawn_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id AND d.decision = 'returned')
      AND (SELECT count(*) FROM approval_decision d WHERE d.request_id = r.id) >= r.required_approvals
  );
$$;--> statement-breakpoint

-- A list that waits or was approved. While there is one, nothing that it rests on may change.
CREATE FUNCTION has_live_list(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM certificate_batch b JOIN approval_request r ON r.id = b.approval_request_id
    WHERE b.event_id = target AND r.withdrawn_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id AND d.decision = 'returned')
  );
$$;--> statement-breakpoint

CREATE FUNCTION current_attendance_import(target uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT id FROM attendance_import i WHERE event_id = target
    AND NOT EXISTS (SELECT 1 FROM attendance_import n WHERE n.replaces_id = i.id);
$$;--> statement-breakpoint

CREATE FUNCTION check_attendance_rule() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.approval_request_id IS NULL THEN
    PERFORM refuse('an attendance rule needs an approval request');
  END IF;
  PERFORM require_open_request(NEW.approval_request_id, 'attendance_rule');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER attendance_rule_check BEFORE INSERT ON attendance_rule
  FOR EACH ROW EXECUTE FUNCTION check_attendance_rule();--> statement-breakpoint

-- An event takes a rule only once that is approved, and with the minutes of that rule.
CREATE FUNCTION check_event_rule() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM attendance_rule WHERE id = NEW.attendance_rule_id
      AND minimum_minutes = NEW.attendance_minimum_minutes AND is_approved(approval_request_id, 'attendance_rule')
  ) THEN
    PERFORM refuse('an event needs an approved attendance rule');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER event_rule_insert BEFORE INSERT ON event
  FOR EACH ROW WHEN (NEW.attendance_rule_id IS NOT NULL) EXECUTE FUNCTION check_event_rule();--> statement-breakpoint
CREATE TRIGGER event_rule_update BEFORE UPDATE ON event
  FOR EACH ROW WHEN (NEW.attendance_rule_id IS NOT NULL
    AND (OLD.attendance_rule_id, OLD.attendance_minimum_minutes)
      IS DISTINCT FROM (NEW.attendance_rule_id, NEW.attendance_minimum_minutes))
  EXECUTE FUNCTION check_event_rule();--> statement-breakpoint

CREATE FUNCTION check_attendance_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  report uuid;
BEGIN
  PERFORM 1 FROM event WHERE id = NEW.event_id FOR UPDATE;
  SELECT import_id INTO report FROM attendance_entry WHERE id = NEW.entry_id AND event_id = NEW.event_id;
  IF report IS DISTINCT FROM current_attendance_import(NEW.event_id) THEN
    PERFORM refuse('only rows of the report in use can be reviewed');
  END IF;
  IF has_live_list(NEW.event_id) THEN
    PERFORM refuse('a list was already sent for this event');
  END IF;
  IF NEW.registration_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM registration WHERE id = NEW.registration_id AND status = 'registered'
  ) THEN
    PERFORM refuse('attendance belongs to someone with a place');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER attendance_review_check BEFORE INSERT ON attendance_review
  FOR EACH ROW EXECUTE FUNCTION check_attendance_review();--> statement-breakpoint

CREATE FUNCTION apply_attendance_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  UPDATE attendance_entry SET registration_id = NEW.registration_id,
    set_aside = CASE WHEN NEW.outcome <> 'matched' THEN NEW.outcome END,
    matched_by = NEW.decided_by, match_reason = NEW.reason
    WHERE id = NEW.entry_id;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER attendance_review_apply AFTER INSERT ON attendance_review
  FOR EACH ROW EXECUTE FUNCTION apply_attendance_review();--> statement-breakpoint

-- The copy on the row follows the reviews, and nothing else.
DROP TRIGGER attendance_entry_guard ON attendance_entry;--> statement-breakpoint
CREATE TRIGGER attendance_entry_guard BEFORE UPDATE ON attendance_entry
  FOR EACH ROW EXECUTE FUNCTION guard_row('registration_id', 'set_aside', 'matched_by', 'match_reason');--> statement-breakpoint
CREATE FUNCTION check_attendance_entry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN
    PERFORM refuse('who a row belongs to changes only through attendance_review');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER attendance_entry_reviewed BEFORE UPDATE ON attendance_entry
  FOR EACH ROW EXECUTE FUNCTION check_attendance_entry();--> statement-breakpoint

-- A report can be replaced until a list that rests on it was sent. Earlier, one judgement locked it (decision 29).
CREATE OR REPLACE FUNCTION check_attendance_import() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target event;
BEGIN
  SELECT * INTO target FROM event WHERE id = NEW.event_id FOR UPDATE;
  IF target.status NOT IN ('published', 'completed') THEN
    PERFORM refuse('attendance belongs to an event that took place');
  END IF;
  IF current_attendance_import(NEW.event_id) IS DISTINCT FROM NEW.replaces_id THEN
    PERFORM refuse('a new attendance report replaces the current one of its event');
  END IF;
  IF has_live_list(NEW.event_id) THEN
    PERFORM refuse('people were already judged by the attendance of this event');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_eligibility_exception() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM event WHERE id = NEW.event_id FOR UPDATE;
  IF has_live_list(NEW.event_id) THEN
    PERFORM refuse('a list was already sent for this event');
  END IF;
  IF TG_OP = 'INSERT' AND NOT EXISTS (
    SELECT 1 FROM attendance_entry WHERE import_id = current_attendance_import(NEW.event_id)
      AND import_id = NEW.import_id AND registration_id = NEW.registration_id AND left_at > joined_at
  ) THEN
    PERFORM refuse('an exception needs attendance in the report in use');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER eligibility_exception_check BEFORE INSERT OR UPDATE ON eligibility_exception
  FOR EACH ROW EXECUTE FUNCTION check_eligibility_exception();--> statement-breakpoint
CREATE TRIGGER eligibility_exception_guard BEFORE UPDATE ON eligibility_exception
  FOR EACH ROW EXECUTE FUNCTION guard_row('withdrawn_at?');--> statement-breakpoint

CREATE OR REPLACE FUNCTION check_eligibility_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM registration r JOIN event e ON e.id = r.event_id
      JOIN attendance_rule a ON a.id = e.attendance_rule_id
    WHERE r.id = NEW.registration_id AND r.status = 'registered'
      AND e.attendance_minimum_minutes = NEW.minimum_minutes
      AND is_approved(a.approval_request_id, 'attendance_rule')
  ) THEN
    PERFORM refuse('eligibility needs the attendance rule set on the event');
  END IF;
  IF NEW.batch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM certificate_batch b JOIN registration r ON r.event_id = b.event_id
    WHERE b.id = NEW.batch_id AND r.id = NEW.registration_id
  ) THEN
    PERFORM refuse('a list judges only people of its own event');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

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
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Kept for good, as in 0003.
CREATE TRIGGER attendance_review_no_change BEFORE UPDATE OR DELETE ON attendance_review
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER attendance_review_no_truncate BEFORE TRUNCATE ON attendance_review
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER eligibility_exception_no_delete BEFORE DELETE ON eligibility_exception
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER eligibility_exception_no_truncate BEFORE TRUNCATE ON eligibility_exception
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
